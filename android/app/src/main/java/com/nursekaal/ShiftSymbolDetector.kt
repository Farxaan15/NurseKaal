
package com.nursekaal

import android.graphics.Bitmap
import android.graphics.Color

object ShiftSymbolDetector {

    private const val SIZE = 96

    private fun luminance(pixel: Int): Double {
        return Color.red(pixel) * 0.299 +
                Color.green(pixel) * 0.587 +
                Color.blue(pixel) * 0.114
    }

    fun recoverShiftCode(
        bitmap: Bitmap,
        recognizedText: String?
    ): String {

        val text = recognizedText
            .orEmpty()
            .trim()

        // Preserve valid OCR text.
        if (text.isNotEmpty()) {
            return when (text) {
                "／", "⁄", "∕" -> "/"
                else -> text
            }
        }

        return if (isForwardSlash(bitmap)) {
            "/"
        } else {
            ""
        }
    }

    fun isForwardSlash(bitmap: Bitmap): Boolean {
        if (bitmap.width < 4 || bitmap.height < 4) return false
        val scaled = Bitmap.createScaledBitmap(bitmap, SIZE, SIZE, true)
        try {
            val pixels = IntArray(SIZE * SIZE)
            scaled.getPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE)
            return RosterSlashStroke.detect(DoubleArray(pixels.size) { luminance(pixels[it]) }, SIZE, SIZE)
        } finally {
            if (scaled !== bitmap) scaled.recycle()
        }
    }
}
