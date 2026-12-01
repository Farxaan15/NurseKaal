
package com.nursekaal
import android.util.Log
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.provider.DocumentsContract
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.media.ExifInterface
import android.os.Build
import android.os.ParcelFileDescriptor

import com.facebook.react.bridge.*
import com.facebook.react.ReactPackage
import com.facebook.react.uimanager.ViewManager

import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.android.gms.tasks.Tasks

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition

import org.json.JSONArray
import org.json.JSONObject

import java.io.File
import java.util.concurrent.Executors

import kotlin.math.abs
import kotlin.math.roundToInt


// ==================================================
// REACT NATIVE PACKAGE
// ==================================================

class NurseKaalPackage : ReactPackage {

    override fun createNativeModules(
        context: ReactApplicationContext
    ): List<NativeModule> {

        android.util.Log.i(
            "NurseKaalNative",
            "Registering extraction, notifications and alarms"
        )

        return listOf(
            NurseKaalNative(context),
            ShiftNotificationModule(context),
            NurseKaalAlarmModule(context),
            NurseKaalAlarmPreferencesModule(context),
            NurseKaalAlarmHealthModule(context),
            NurseKaalPrivacyModule(context),
        )
    }

    override fun createViewManagers(
        context: ReactApplicationContext
    ): List<ViewManager<*, *>> {

        return emptyList()
    }
}

// ==================================================
// NATIVE MODULE
// ==================================================

class NurseKaalNative(
    private val ctx: ReactApplicationContext
) : ReactContextBaseJavaModule(ctx) {

    companion object {
        private const val PICK_REQUEST = 8124
        private const val MAX_PDF_PAGES = 30
        private const val PDF_RENDER_SIZE = 3600.0
        private const val MAX_IMAGE_SIZE = 4000
    }

    private val executor =
        Executors.newSingleThreadExecutor()

    private var picker: Promise? = null

    override fun getName(): String {
        return "NurseKaalNative"
    }

    @ReactMethod
    fun getInstalledVersionCode(promise: Promise) {
        promise.resolve(BuildConfig.VERSION_CODE)
    }

    init {
        PDFBoxResourceLoader.init(ctx)

        ctx.addActivityEventListener(
            object : BaseActivityEventListener() {

                override fun onActivityResult(
                    activity: Activity,
                    requestCode: Int,
                    resultCode: Int,
                    intent: Intent?
                ) {
                    if (requestCode != PICK_REQUEST) {
                        return
                    }

                    val promise = picker ?: return
                    picker = null

                    try {
                        if (
                            resultCode == Activity.RESULT_OK &&
                            intent != null
                        ) {
                            promise.resolve(files(intent))
                        } else {
                            promise.resolve(
                                Arguments.createArray()
                            )
                        }
                    } catch (e: Exception) {
                        promise.reject("PICK_FAILED", e)
                    }
                }
            }
        )
    }


    // ==================================================
    // DOCUMENT METADATA
    // ==================================================

    private fun documentName(uri: Uri): String {

        var name = "Document"

        try {
            ctx.contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->

                if (cursor.moveToFirst()) {
                    name = cursor.getString(0) ?: name
                }
            }
        } catch (_: Exception) {
            // Some providers do not expose metadata.
        }

        return name
    }


    private fun isPdf(uri: Uri): Boolean {

        val mime = ctx.contentResolver.getType(uri)

        if (mime == "application/pdf") {
            return true
        }

        return documentName(uri)
            .endsWith(".pdf", ignoreCase = true)
    }


    // ==================================================
    // FILE PICKER AND SHARED DOCUMENTS
    // ==================================================

    @Suppress("DEPRECATION")
    private fun files(intent: Intent): WritableArray {

        val uris = linkedSetOf<Uri>()

        intent.data?.let {
            uris.add(it)
        }

        intent.clipData?.let { clip ->

            for (i in 0 until clip.itemCount) {

                clip.getItemAt(i).uri?.let {
                    uris.add(it)
                }
            }
        }

        if (intent.action == Intent.ACTION_SEND) {

            intent.getParcelableExtra<Uri>(
                Intent.EXTRA_STREAM
            )?.let {
                uris.add(it)
            }
        }

        if (
            intent.action ==
            Intent.ACTION_SEND_MULTIPLE
        ) {
            intent.getParcelableArrayListExtra<Uri>(
                Intent.EXTRA_STREAM
            )?.let {
                uris.addAll(it)
            }
        }

        val result = Arguments.createArray()

        for (uri in uris) {

            if (uri.scheme != "content") {
                continue
            }

            try {
                if (
                    intent.flags and
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION != 0
                ) {
                    ctx.contentResolver
                        .takePersistableUriPermission(
                            uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                        )
                }
            } catch (_: Exception) {
                // Shared files may only grant temporary access.
            }

            val item = Arguments.createMap()

            item.putString("uri", uri.toString())
            item.putString("name", documentName(uri))

            item.putString(
                "mimeType",
                ctx.contentResolver.getType(uri)
                    ?: "application/octet-stream"
            )

            result.pushMap(item)
        }

        return result
    }


    @ReactMethod
    fun pickFiles(promise: Promise) {

        val activity = ctx.currentActivity

        if (activity == null) {
            promise.reject(
                "NO_ACTIVITY",
                "Open NurseKaal first."
            )
            return
        }

        if (picker != null) {
            promise.reject(
                "BUSY",
                "The document picker is already open."
            )
            return
        }

        picker = promise

        try {

            val intent = Intent(
                Intent.ACTION_OPEN_DOCUMENT
            ).apply {

                addCategory(Intent.CATEGORY_OPENABLE)

                type = "*/*"

                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf(
                        "application/pdf",
                        "image/*"
                    )
                )

                putExtra(
                    Intent.EXTRA_ALLOW_MULTIPLE,
                    true
                )

                addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )

                addFlags(
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                )

                if (Build.VERSION.SDK_INT >= 26) {

                    val whatsappFolder = Uri.parse(
                        "content://com.android.externalstorage.documents/" +
                        "document/primary%3AAndroid%2Fmedia%2F" +
                        "com.whatsapp%2FWhatsApp%2FMedia"
                    )

                    putExtra(
                        DocumentsContract.EXTRA_INITIAL_URI,
                        whatsappFolder
                    )
                }
            }

            activity.startActivityForResult(
                intent,
                PICK_REQUEST
            )

        } catch (e: Exception) {

            picker = null

            promise.reject(
                "PICK_FAILED",
                e
            )
        }
    }


    @ReactMethod
    fun hasShared(promise: Promise) {

        val action = ctx.currentActivity
            ?.intent
            ?.action

        promise.resolve(
            action == Intent.ACTION_SEND ||
            action == Intent.ACTION_SEND_MULTIPLE
        )
    }


    @ReactMethod
    fun consumeShared(promise: Promise) {

        try {

            val activity = ctx.currentActivity
            val intent = activity?.intent

            val result = if (
                intent != null &&
                (
                    intent.action == Intent.ACTION_SEND ||
                    intent.action == Intent.ACTION_SEND_MULTIPLE
                )
            ) {
                files(intent)
            } else {
                Arguments.createArray()
            }

            activity?.intent =
                Intent(Intent.ACTION_MAIN)

            promise.resolve(result)

        } catch (e: Exception) {

            promise.reject(
                "SHARE_FAILED",
                e
            )
        }
    }


    // ==================================================
    // DIGITAL PDF TEXT EXTRACTION
    // ==================================================

    private fun digitalPage(
        doc: PDDocument,
        index: Int
    ): JSONObject? {

        val elements = JSONArray()

        val stripper = object : PDFTextStripper() {

            override fun writeString(
                text: String,
                positions: MutableList<TextPosition>
            ) {

                var word =
                    mutableListOf<TextPosition>()

                fun flush() {

                    if (word.isEmpty()) return

                    val first = word.first()
                    val last = word.last()

                    val value = word.joinToString("") {
                        it.unicode
                    }

                    elements.put(
                        JSONObject()
                            .put("text", value)
                            .put(
                                "left",
                                first.xDirAdj.toDouble()
                            )
                            .put(
                                "right",
                                (
                                    last.xDirAdj +
                                    last.widthDirAdj
                                ).toDouble()
                            )
                            .put(
                                "top",
                                (
                                    first.yDirAdj -
                                    first.heightDir
                                ).toDouble()
                            )
                            .put(
                                "bottom",
                                first.yDirAdj.toDouble()
                            )
                    )

                    word = mutableListOf()
                }

                for (pos in positions) {

                    val prev = word.lastOrNull()

                    if (prev != null) {

                        val horizontalGap =
                            pos.xDirAdj -
                            prev.xDirAdj -
                            prev.widthDirAdj

                        val verticalGap =
                            abs(
                                pos.yDirAdj -
                                prev.yDirAdj
                            )

                        if (
                            horizontalGap >
                            maxOf(
                                1f,
                                prev.widthOfSpace * 0.55f
                            ) ||
                            verticalGap >
                            maxOf(
                                2f,
                                prev.heightDir * 0.5f
                            )
                        ) {
                            flush()
                        }
                    }

                    if (pos.unicode.isBlank()) {
                        flush()
                    } else {
                        word.add(pos)
                    }
                }

                flush()
            }
        }

        stripper.sortByPosition = true
        stripper.startPage = index + 1
        stripper.endPage = index + 1

        stripper.getText(doc)

        if (elements.length() < 20) {
            return null
        }

        return JSONObject()
            .put("page", index + 1)
            .put("method", "pdf-text")
            .put("elements", elements)
    }


    // ==================================================
    // OFFLINE OCR
    // ==================================================

    private fun readImage(
        image: InputImage,
        pageNumber: Int,
        bitmap: Bitmap?,
        employeeId: String,
        expectedDays: Int,
        recognizer: TextRecognizer
    ): JSONObject {

        val recognizedText = Tasks.await(
            recognizer.process(image)
        )

        val elements = JSONArray()

        for (block in recognizedText.textBlocks) {

            for (line in block.lines) {

                for (element in line.elements) {

                    val bounds =
                        element.boundingBox ?: continue

                    elements.put(
                        JSONObject()
                            .put(
                                "text",
                                element.text
                            )
                            .put(
                                "left",
                                bounds.left
                            )
                            .put(
                                "right",
                                bounds.right
                            )
                            .put(
                                "top",
                                bounds.top
                            )
                            .put(
                                "bottom",
                                bounds.bottom
                            )
                    )
                }
            }
        }

        val pageData = JSONObject()
            .put("page", pageNumber)
            .put("method", "local-ocr")
            .put("elements", elements)

        // Physical table extraction is used for
        // monthly rosters with a known employee ID.

        if (
            bitmap != null &&
            employeeId.isNotBlank() &&
            expectedDays in 28..31
        ) {

            val grid = try {

                RosterGridExtractor.extract(
                    bitmap,
                    elements,
                    employeeId,
                    expectedDays,
                    recognizer
                )

            } catch (e: Exception) {

                JSONObject()
                    .put(
                        "status",
                        "grid-exception"
                    )
                    .put(
                        "error",
                        e.javaClass.simpleName
                    )
            }

            pageData.put("grid", grid)
        }

        return pageData
    }


    // ==================================================
    // PDF PROCESSING
    // ==================================================

    private fun processPdf(
        uri: Uri,
        employeeId: String,
        expectedDays: Int,
        recognizer: TextRecognizer,
        pages: JSONArray
    ) {

        val temp = File.createTempFile(
            "roster-",
            ".pdf",
            ctx.cacheDir
        )

        try {

            val input = ctx.contentResolver
                .openInputStream(uri)
                ?: error("Unable to open PDF.")

            input.use { source ->

                temp.outputStream().use { output ->
                    source.copyTo(output)
                }
            }

            val digital = if (employeeId.isBlank()) {

                try {
                    PDDocument.load(temp)
                } catch (_: Exception) {
                    null
                }

            } else {
                null
            }

            try {

                ParcelFileDescriptor.open(
                    temp,
                    ParcelFileDescriptor.MODE_READ_ONLY
                ).use { fd ->

                    PdfRenderer(fd).use { pdf ->

                        require(
                            pdf.pageCount <= MAX_PDF_PAGES
                        ) {
                            "Maximum $MAX_PDF_PAGES pages per PDF."
                        }

                        for (i in 0 until pdf.pageCount) {

                            val extracted = try {

                                digital?.let {
                                    digitalPage(it, i)
                                }

                            } catch (_: Exception) {
                                null
                            }

                            if (
                                extracted != null &&
                                employeeId.isBlank()
                            ) {

                                pages.put(extracted)

                                continue
                            }

                            pdf.openPage(i).use { page ->

                                val scale =
                                    PDF_RENDER_SIZE /
                                    maxOf(
                                        page.width,
                                        page.height
                                    )

                                val width = maxOf(
                                    1,
                                    (
                                        page.width * scale
                                    ).roundToInt()
                                )

                                val height = maxOf(
                                    1,
                                    (
                                        page.height * scale
                                    ).roundToInt()
                                )

                                val bitmap =
                                    Bitmap.createBitmap(
                                        width,
                                        height,
                                        Bitmap.Config.ARGB_8888
                                    )

                                try {

                                    bitmap.eraseColor(
                                        Color.WHITE
                                    )

                                    page.render(
                                        bitmap,
                                        null,
                                        null,
                                        PdfRenderer.Page
                                            .RENDER_MODE_FOR_DISPLAY
                                    )

                                    val image =
                                        InputImage.fromBitmap(
                                            bitmap,
                                            0
                                        )

                                    val result = readImage(
                                        image,
                                        i + 1,
                                        bitmap,
                                        employeeId,
                                        expectedDays,
                                        recognizer
                                    )

                                    pages.put(result)

                                } finally {

                                    bitmap.recycle()
                                }
                            }
                        }
                    }
                }

            } finally {

                digital?.close()
            }

        } finally {

            temp.delete()
        }
    }


    // ==================================================
    // SCREENSHOT AND IMAGE PROCESSING
    // ==================================================

    private fun processImage(
        uri: Uri,
        employeeId: String,
        expectedDays: Int,
        recognizer: TextRecognizer,
        pages: JSONArray
    ) {

        // Daily assignments use normal OCR.

        if (employeeId.isBlank()) {

            val image = InputImage.fromFilePath(
                ctx,
                uri
            )

            pages.put(
                readImage(
                    image,
                    1,
                    null,
                    employeeId,
                    expectedDays,
                    recognizer
                )
            )

            return
        }

        // Monthly rosters need the original bitmap
        // for detecting physical table boundaries.

        val bounds =
            BitmapFactory.Options().apply {
                inJustDecodeBounds = true
            }

        ctx.contentResolver
            .openInputStream(uri)
            ?.use { stream ->

                BitmapFactory.decodeStream(
                    stream,
                    null,
                    bounds
                )
            }

        require(
            bounds.outWidth > 0 &&
            bounds.outHeight > 0
        ) {
            "Unable to determine image dimensions."
        }

        var sampleSize = 1

        while (
            maxOf(
                bounds.outWidth,
                bounds.outHeight
            ) / sampleSize > MAX_IMAGE_SIZE
        ) {
            sampleSize *= 2
        }

        val options =
            BitmapFactory.Options().apply {

                inSampleSize = sampleSize

                inPreferredConfig =
                    Bitmap.Config.ARGB_8888
            }

        val original = ctx.contentResolver
            .openInputStream(uri)
            ?.use { stream ->

                BitmapFactory.decodeStream(
                    stream,
                    null,
                    options
                )

            } ?: error("Unable to decode image.")

        var bitmap = original

        try {

            val orientation = try {

                ctx.contentResolver
                    .openInputStream(uri)
                    ?.use { stream ->

                        ExifInterface(stream)
                            .getAttributeInt(
                                ExifInterface.TAG_ORIENTATION,
                                1
                            )
                    } ?: 1

            } catch (_: Exception) {
                1
            }

            // Mirrored EXIF images use standard OCR
            // rather than an incorrectly aligned grid.

            if (
                orientation in listOf(2, 4, 5, 7)
            ) {

                val image = InputImage.fromFilePath(
                    ctx,
                    uri
                )

                pages.put(
                    readImage(
                        image,
                        1,
                        null,
                        employeeId,
                        expectedDays,
                        recognizer
                    )
                )

                return
            }

            val rotation = when (orientation) {

                3 -> 180f

                6 -> 90f

                8 -> 270f

                else -> 0f
            }

            if (rotation != 0f) {

                val matrix = Matrix().apply {
                    postRotate(rotation)
                }

                bitmap = Bitmap.createBitmap(
                    original,
                    0,
                    0,
                    original.width,
                    original.height,
                    matrix,
                    true
                )
            }

            val image = InputImage.fromBitmap(
                bitmap,
                0
            )

            pages.put(
                readImage(
                    image,
                    1,
                    bitmap,
                    employeeId,
                    expectedDays,
                    recognizer
                )
            )

        } finally {

            if (bitmap !== original) {
                bitmap.recycle()
            }

            original.recycle()
        }
    }


    // ==================================================
    // REACT NATIVE EXTRACTION METHODS
    // ==================================================

    @ReactMethod
    fun recognize(
        value: String,
        promise: Promise
    ) {

        recognizeInternal(
            value,
            "",
            0,
            promise
        )
    }


    @ReactMethod
    fun recognizeRoster(
        value: String,
        employeeId: String,
        expectedDays: Int,
        promise: Promise
    ) {

        val id = employeeId.trim()

        if (id.isBlank()) {

            promise.reject(
                "INVALID_ID",
                "Employee ID is required."
            )

            return
        }

        if (expectedDays !in 28..31) {

            promise.reject(
                "INVALID_MONTH",
                "Invalid number of calendar days."
            )

            return
        }

        recognizeInternal(
            value,
            id,
            expectedDays,
            promise
        )
    }


    // ==================================================
    // MAIN EXTRACTION CONTROLLER
    // ==================================================

    private fun recognizeInternal(
        value: String,
        employeeId: String,
        expectedDays: Int,
        promise: Promise
    ) {

        executor.execute {

            val recognizer =
                TextRecognition.getClient(
                    TextRecognizerOptions.DEFAULT_OPTIONS
                )

            try {

                val uri = Uri.parse(value)

                require(uri.scheme == "content") {
                    "Unsupported document URI."
                }

                val pages = JSONArray()

                if (isPdf(uri)) {

                    processPdf(
                        uri,
                        employeeId,
                        expectedDays,
                        recognizer,
                        pages
                    )

                } else {

                    processImage(
                        uri,
                        employeeId,
                        expectedDays,
                        recognizer,
                        pages
                    )
                }

                promise.resolve(
                    pages.toString()
                )

            } catch (e: Exception) {

                promise.reject(
                    "OCR_FAILED",
                    e
                )

            } finally {

                recognizer.close()
            }
        }
    }
}
