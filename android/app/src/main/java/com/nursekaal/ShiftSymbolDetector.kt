
package com.nursekaal

import android.graphics.Bitmap
import android.graphics.Color
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

object ShiftSymbolDetector {

    private const val SIZE = 96

    private data class Point(
        val x: Double,
        val y: Double
    )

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

        if (bitmap.width < 4 ||
            bitmap.height < 4
        ) {
            return false
        }

        val scaled = Bitmap.createScaledBitmap(
            bitmap,
            SIZE,
            SIZE,
            true
        )

        try {

            val pixels = IntArray(SIZE * SIZE)

            scaled.getPixels(
                pixels,
                0,
                SIZE,
                0,
                0,
                SIZE,
                SIZE
            )

            val gray = DoubleArray(pixels.size) {
                luminance(pixels[it])
            }

            // Different margins accommodate
            // imperfect physical cell crops.
            val margins = intArrayOf(8, 12, 16)

            var successfulChecks = 0

            for (margin in margins) {

                if (detectStroke(gray, margin)) {
                    successfulChecks++
                }
            }

            // Require agreement across crop variants.
            return successfulChecks >= 2

        } finally {

            if (scaled !== bitmap) {
                scaled.recycle()
            }
        }
    }

    private fun detectStroke(
        gray: DoubleArray,
        margin: Int
    ): Boolean {

        val values = mutableListOf<Double>()

        for (y in margin until SIZE - margin) {
            for (x in margin until SIZE - margin) {
                values.add(gray[y * SIZE + x])
            }
        }

        if (values.isEmpty()) {
            return false
        }

        values.sort()

        // Estimate the local background brightness.
        // Works better on white, gray and green cells.
        val background =
            values[(values.size * 0.80).toInt()]

        val darkReference =
            values[(values.size * 0.02).toInt()]

        val contrast = background - darkReference

        // Reject cells without meaningful contrast.
        if (contrast < 25.0) {
            return false
        }

        val threshold = min(
            155.0,
            background - max(
                28.0,
                contrast * 0.38
            )
        )

        val points = mutableListOf<Point>()

        for (y in margin until SIZE - margin) {

            for (x in margin until SIZE - margin) {

                if (gray[y * SIZE + x] < threshold) {

                    points.add(
                        Point(
                            x.toDouble(),
                            y.toDouble()
                        )
                    )
                }
            }
        }

        if (points.size < 12) {
            return false
        }

        val interiorSize = SIZE - margin * 2

        val inkRatio =
            points.size.toDouble() /
                    (interiorSize * interiorSize)

        // Reject blank cells and dense characters.
        if (inkRatio < 0.002 ||
            inkRatio > 0.23
        ) {
            return false
        }

        val minX = points.minOf { it.x }
        val maxX = points.maxOf { it.x }
        val minY = points.minOf { it.y }
        val maxY = points.maxOf { it.y }

        val spanX = maxX - minX
        val spanY = maxY - minY

        if (spanX < 6.0 ||
            spanY < 15.0
        ) {
            return false
        }

        val meanX =
            points.map { it.x }.average()

        val meanY =
            points.map { it.y }.average()

        var varianceX = 0.0
        var varianceY = 0.0
        var covariance = 0.0

        for (point in points) {

            val dx = point.x - meanX
            val dy = point.y - meanY

            varianceX += dx * dx
            varianceY += dy * dy
            covariance += dx * dy
        }

        if (varianceX <= 0.0 ||
            varianceY <= 0.0
        ) {
            return false
        }

        val correlation =
            covariance /
                    sqrt(varianceX * varianceY)

        // Forward slash must have negative slope.
        if (correlation > -0.80) {
            return false
        }

        val slope = covariance / varianceX

        if (slope > -0.35 ||
            slope < -10.0
        ) {
            return false
        }

        val denominator =
            sqrt(1.0 + slope * slope)

        var alignedPixels = 0

        for (point in points) {

            val expectedY =
                meanY +
                        slope * (point.x - meanX)

            val distance =
                abs(point.y - expectedY) /
                        denominator

            if (distance <= 4.5) {
                alignedPixels++
            }
        }

        val alignment =
            alignedPixels.toDouble() /
                    points.size

        // Check that the diagonal stroke spans
        // multiple vertical sections.
        val occupiedBands = mutableSetOf<Int>()

        for (point in points) {

            val band = (
                (point.y - minY) /
                max(1.0, spanY) * 5
            ).toInt().coerceIn(0, 4)

            occupiedBands.add(band)
        }

        return alignment >= 0.88 &&
                occupiedBands.size >= 4
    }
}
