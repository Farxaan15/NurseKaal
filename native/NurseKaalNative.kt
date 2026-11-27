package com.nursekaal

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import com.facebook.react.bridge.*
import com.facebook.react.ReactPackage
import com.facebook.react.uimanager.ViewManager
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.android.gms.tasks.Tasks
import org.json.JSONArray
import org.json.JSONObject
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.File
import java.util.concurrent.Executors

class NurseKaalPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(NurseKaalNative(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
class NurseKaalNative(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    private val executor = Executors.newSingleThreadExecutor()
    private var picker: Promise? = null
    override fun getName() = "NurseKaalNative"
    init { PDFBoxResourceLoader.init(ctx); ctx.addActivityEventListener(object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, intent: Intent?) {
            if (requestCode != 8124) return
            val promise = picker ?: return
            picker = null
            try { promise.resolve(if (resultCode == Activity.RESULT_OK && intent != null) files(intent) else Arguments.createArray()) }
            catch (e: Exception) { promise.reject("PICK_FAILED", e) }
        }
    }) }
    private fun files(intent: Intent): WritableArray {
        val uris = linkedSetOf<Uri>()
        intent.data?.let { uris.add(it) }
        intent.clipData?.let { c -> for(i in 0 until c.itemCount) c.getItemAt(i).uri?.let { uris.add(it) } }
        @Suppress("DEPRECATION")
        if (intent.action == Intent.ACTION_SEND) intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.add(it) }
        @Suppress("DEPRECATION")
        if (intent.action == Intent.ACTION_SEND_MULTIPLE) intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.addAll(it) }
        val result = Arguments.createArray()
        for (uri in uris) {
            if (uri.scheme != "content") continue
            var name = "Document"
            ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if(it.moveToFirst()) name = it.getString(0) ?: name }
            result.pushMap(Arguments.createMap().apply { putString("uri", uri.toString()); putString("name", name) })
        }
        return result
    }
    @ReactMethod fun pickFiles(promise: Promise) {
        val activity = ctx.currentActivity ?: run { promise.reject("NO_ACTIVITY", "Open NurseKaal first"); return }
        if (picker != null) { promise.reject("BUSY", "Picker already open"); return }
        picker = promise
        try { activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE); type = "*/*"; putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "image/*")); putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true); if (android.os.Build.VERSION.SDK_INT >= 26) putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, Uri.parse("content://com.android.externalstorage.documents/document/primary%3AAndroid%2Fmedia%2Fcom.whatsapp%2FWhatsApp%2FMedia")); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }, 8124) } catch(e: Exception) { picker = null; promise.reject("PICK_FAILED",e) }
    }
    @ReactMethod fun hasShared(promise: Promise) { promise.resolve(ctx.currentActivity?.intent?.action in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) }
    @ReactMethod fun consumeShared(promise: Promise) {
        try { val activity = ctx.currentActivity; val intent = activity?.intent
            val result = if(intent != null && intent.action in listOf(Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE)) files(intent) else Arguments.createArray()
            activity?.intent = Intent(Intent.ACTION_MAIN); promise.resolve(result)
        } catch(e: Exception) { promise.reject("SHARE_FAILED",e) }
    }
    private fun digitalPage(doc: PDDocument, index: Int): JSONObject? {
        val elements = JSONArray()
        val stripper = object : PDFTextStripper() {
            override fun writeString(text: String, positions: MutableList<TextPosition>) {
                var word = mutableListOf<TextPosition>()
                fun flush() {
                    if (word.isEmpty()) return
                    val first = word.first(); val last = word.last()
                    val value = word.joinToString("") { it.unicode }
                    elements.put(JSONObject().put("text",value).put("left",first.xDirAdj.toDouble()).put("right",(last.xDirAdj+last.widthDirAdj).toDouble()).put("top",(first.yDirAdj-first.heightDir).toDouble()).put("bottom",first.yDirAdj.toDouble()))
                    word = mutableListOf()
                }
                for (pos in positions) {
                    val prev = word.lastOrNull()
                    if (prev != null && (pos.xDirAdj-prev.xDirAdj-prev.widthDirAdj > maxOf(1f,prev.widthOfSpace*0.55f) || kotlin.math.abs(pos.yDirAdj-prev.yDirAdj)>maxOf(2f,prev.heightDir*0.5f))) flush()
                    if (pos.unicode.isBlank()) flush() else word.add(pos)
                }
                flush()
            }
        }
        stripper.sortByPosition = true
        stripper.startPage = index+1; stripper.endPage = index+1
        stripper.getText(doc)
        return if(elements.length() >= 20) JSONObject().put("page",index+1).put("method","pdf-text").put("elements",elements) else null
    }
    @ReactMethod fun recognize(value: String, promise: Promise) { executor.execute {
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        var temp: File? = null
        try {
            val uri = Uri.parse(value); require(uri.scheme == "content")
            val pages = JSONArray()
            fun read(image: InputImage, page: Int) {
                val text = Tasks.await(recognizer.process(image))
                val elements = JSONArray()
                for (block in text.textBlocks) for (line in block.lines) for (el in line.elements) {
                    val b = el.boundingBox ?: continue
                    elements.put(JSONObject().put("text",el.text).put("left",b.left).put("right",b.right).put("top",b.top).put("bottom",b.bottom))
                }
                pages.put(JSONObject().put("page",page).put("method","local-ocr").put("elements",elements))
            }
            if (ctx.contentResolver.getType(uri) == "application/pdf") {
                temp = File.createTempFile("roster-", ".pdf", ctx.cacheDir)
                ctx.contentResolver.openInputStream(uri)!!.use { input -> temp!!.outputStream().use { output -> input.copyTo(output) } }
                android.os.ParcelFileDescriptor.open(temp,android.os.ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                    PdfRenderer(fd).use { pdf ->
                        require(pdf.pageCount <= 30) { "Maximum 30 pages per PDF" }
                        val digital = try { PDDocument.load(temp!!) } catch (_: Exception) { null }
                        try { for(i in 0 until pdf.pageCount) {
                            val extracted = try { digital?.let { digitalPage(it,i) } } catch (_: Exception) { null }
                            if(extracted != null) { pages.put(extracted); continue }
                            pdf.openPage(i).use { page ->
                            val scale = 3000.0 / maxOf(page.width,page.height)
                            val bmp = Bitmap.createBitmap(maxOf(1,(page.width*scale).toInt()),maxOf(1,(page.height*scale).toInt()),Bitmap.Config.ARGB_8888)
                            try { bmp.eraseColor(Color.WHITE); page.render(bmp,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY); read(InputImage.fromBitmap(bmp,0),i+1) } finally { bmp.recycle() }
                        } } } finally { digital?.close() }
                    }
                }
            } else read(InputImage.fromFilePath(ctx,uri),1)
            promise.resolve(pages.toString())
        } catch(e: Exception) { promise.reject("OCR_FAILED",e) } finally { temp?.delete(); recognizer.close() }
    } }
}

