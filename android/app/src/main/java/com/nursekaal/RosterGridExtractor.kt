
package com.nursekaal

import android.graphics.Bitmap
import android.graphics.Color
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognizer
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.roundToInt

object RosterGridExtractor {

    private data class Token(
        val text: String,
        val left: Double,
        val top: Double,
        val right: Double,
        val bottom: Double
    ) {
        val x get() = (left + right) / 2.0
        val y get() = (top + bottom) / 2.0
        val height get() = bottom - top
    }

    private data class Grid(
        val borders: List<Int>,
        val pitch: Double,
        val anchors: Int,
        val score: Double
    )

    private fun tokens(elements: JSONArray): List<Token> {
        return (0 until elements.length()).mapNotNull { i ->
            val e = elements.optJSONObject(i)
                ?: return@mapNotNull null

            val token = Token(
                e.optString("text"),
                e.optDouble("left"),
                e.optDouble("top"),
                e.optDouble("right"),
                e.optDouble("bottom")
            )

            if (
                token.left.isFinite() &&
                token.right.isFinite() &&
                token.top.isFinite() &&
                token.bottom.isFinite() &&
                token.right > token.left &&
                token.bottom > token.top
            ) token else null
        }
    }

    // Detect dark pixels belonging to table borders.
    private fun dark(pixel: Int): Boolean {
        return maxOf(
            Color.red(pixel),
            Color.green(pixel),
            Color.blue(pixel)
        ) < 145
    }

    // Combine neighboring dark-line positions.
    private fun peaks(
        scores: DoubleArray,
        threshold: Double
    ): List<Int> {

        val result = mutableListOf<Int>()
        var i = 0

        while (i < scores.size) {
            if (scores[i] < threshold) {
                i++
                continue
            }

            val start = i

            while (
                i < scores.size &&
                scores[i] >= threshold
            ) {
                i++
            }

            result.add((start + i - 1) / 2)
        }

        return result
    }

    private fun verticalLines(
        bitmap: Bitmap,
        employee: Token
    ): List<Int> {

        val width = bitmap.width

        val radius = maxOf(
            20,
            (employee.height * 4.0).roundToInt()
        )

        val top = (
            employee.y.roundToInt() - radius
        ).coerceIn(0, bitmap.height - 1)

        val bottom = (
            employee.y.roundToInt() + radius
        ).coerceIn(top + 1, bitmap.height)

        val scores = DoubleArray(width)
        val pixels = IntArray(width)

        for (y in top until bottom) {
            bitmap.getPixels(
                pixels, 0, width,
                0, y, width, 1
            )

            for (x in pixels.indices) {
                if (dark(pixels[x])) {
                    scores[x]++
                }
            }
        }

        for (x in scores.indices) {
            scores[x] /= (bottom - top).toDouble()
        }

        return peaks(scores, 0.55)
    }

    private fun horizontalLines(
        bitmap: Bitmap,
        left: Int,
        right: Int,
        employee: Token
    ): List<Int> {

        val x1 = left.coerceIn(0, bitmap.width - 1)
        val x2 = right.coerceIn(x1 + 1, bitmap.width)
        val width = x2 - x1

        val radius = maxOf(
            10,
            (employee.height * 3).roundToInt()
        )

        val y1 = (
            employee.y.roundToInt() - radius
        ).coerceIn(0, bitmap.height - 1)

        val y2 = (
            employee.y.roundToInt() + radius
        ).coerceIn(y1 + 1, bitmap.height)

        val scores = DoubleArray(y2 - y1)
        val pixels = IntArray(width)

        for (y in y1 until y2) {
            bitmap.getPixels(
                pixels, 0, width,
                x1, y, width, 1
            )

            scores[y - y1] =
                pixels.count { dark(it) }.toDouble() /
                    width.toDouble()
        }

        return peaks(scores, 0.55).map { it + y1 }
    }

    // Cross-check physical columns against OCR dates.
    private fun verifyHeaders(
        tokens: List<Token>,
        employee: Token,
        borders: List<Int>,
        expectedDays: Int
    ): Int {

        val candidates = tokens.filter {
            it.y < employee.y &&
            it.x > borders.first() &&
            it.text.trim().matches(
                Regex("\\d{1,2}")
            )
        }

        var best = 0

        for (seed in candidates) {
            val tolerance = maxOf(
                3.0,
                seed.height * 1.2
            )

            val band = candidates.filter {
                abs(it.y - seed.y) <= tolerance
            }

            val matched = mutableSetOf<Int>()
            var contradictory = false

            for (token in band) {
                val day =
                    token.text.trim().toIntOrNull()
                        ?: continue

                if (day !in 1..31) continue

                if (day > expectedDays) {
                    val pitch =
                        borders.last() -
                            borders[borders.size - 2]

                    val nextX =
                        borders.last() + pitch / 2.0

                    if (
                        day == expectedDays + 1 &&
                        abs(token.x - nextX) <
                            pitch * 0.35
                    ) {
                        contradictory = true
                    }

                    continue
                }

                val left = borders[day - 1]
                val right = borders[day]

                val center = (left + right) / 2.0
                val width = right - left

                if (
                    abs(token.x - center) <=
                        width * 0.42
                ) {
                    matched.add(day)
                }
            }

            if (contradictory) continue

            val first = matched.minOrNull() ?: continue
            val last = matched.maxOrNull() ?: continue

            if (
                first <= 3 &&
                last >= expectedDays - 2
            ) {
                best = maxOf(best, matched.size)
            }
        }

        return best
    }

    private fun findGrid(
        lines: List<Int>,
        employee: Token,
        tokens: List<Token>,
        expectedDays: Int
    ): Grid? {

        // The first calendar border should be
        // immediately to the right of the employee ID.
        val possibleStarts = lines.filter {
            it >= employee.right - 2 &&
            it > employee.x &&
            it - employee.right <=
                employee.height * 3
        }

        val options = mutableListOf<Grid>()

        for (start in possibleStarts) {

            val nextCandidates = lines.filter {
                it > start &&
                it - start >= employee.height * 0.65 &&
                it - start <= employee.height * 4
            }

            for (next in nextCandidates) {

                val pitch = (next - start).toDouble()
                val borders = mutableListOf(start)

                var totalError = 0.0
                var valid = true

                for (day in 1..expectedDays) {

                    val predicted = start + day * pitch

                    val nearest = lines
                        .filter { it > borders.last() }
                        .minByOrNull {
                            abs(it - predicted)
                        }

                    if (
                        nearest == null ||
                        abs(nearest - predicted) >
                            pitch * 0.22
                    ) {
                        valid = false
                        break
                    }

                    totalError +=
                        abs(nearest - predicted) / pitch

                    borders.add(nearest)
                }

                if (!valid) continue

                val anchors = verifyHeaders(
                    tokens,
                    employee,
                    borders,
                    expectedDays
                )

                val required = maxOf(
                    8,
                    ceil(expectedDays * 0.35).toInt()
                )

                if (anchors < required) continue

                options.add(
                    Grid(
                        borders = borders,
                        pitch = pitch,
                        anchors = anchors,
                        score = anchors * 10.0 - totalError
                    )
                )
            }
        }

        val sorted = options.sortedByDescending {
            it.score
        }

        val best = sorted.firstOrNull() ?: return null

        // Refuse ambiguous competing grids.
        val conflict = sorted.drop(1).any {
            abs(it.score - best.score) < 2.0 &&
                it.borders != best.borders
        }

        return if (conflict) null else best
    }

    // Read one physical shift cell independently.
    private fun readCell(
        bitmap: Bitmap,
        recognizer: TextRecognizer,
        left: Int,
        top: Int,
        right: Int,
        bottom: Int
    ): String {

        val marginX = maxOf(
            1,
            ((right - left) * 0.09).roundToInt()
        )

        val marginY = maxOf(
            1,
            ((bottom - top) * 0.10).roundToInt()
        )

        val x = left + marginX
        val y = top + marginY
        val width = right - left - marginX * 2
        val height = bottom - top - marginY * 2

        if (width < 3 || height < 3) return ""

        if (
            x < 0 || y < 0 ||
            x + width > bitmap.width ||
            y + height > bitmap.height
        ) return ""

        val cropped = Bitmap.createBitmap(
            bitmap,
            x, y,
            width, height
        )

        val scale = (
            100.0 / height.toDouble()
        ).coerceIn(1.0, 6.0)

        val enlarged = Bitmap.createScaledBitmap(
            cropped,
            (width * scale).roundToInt(),
            (height * scale).roundToInt(),
            true
        )

        try {
            val image = InputImage.fromBitmap(
                enlarged, 0
            )

            val result = Tasks.await(
                recognizer.process(image)
            )

           val recognizedCode = result.text
            .replace(Regex("\\s+"), "")
            .trim()

        return ShiftSymbolDetector.recoverShiftCode(
            enlarged,
            recognizedCode
        )

        } finally {
            if (enlarged !== cropped) {
                enlarged.recycle()
            }

            if (cropped !== bitmap) {
                cropped.recycle()
            }
        }
    }

    fun extract(
        bitmap: Bitmap,
        elements: JSONArray,
        employeeId: String,
        expectedDays: Int,
        recognizer: TextRecognizer
    ): JSONObject {

        val result = JSONObject()

        if (expectedDays !in 28..31) {
            return result.put(
                "status",
                "invalid-month"
            )
        }

        val allTokens = tokens(elements)

        val employees = allTokens.filter { token ->
            Regex("\\d+")
                .findAll(token.text)
                .any { it.value == employeeId }
        }

        result.put("idMatches", employees.size)

        if (employees.isEmpty()) {
            return result.put("status", "id-not-found")
        }

        if (employees.size != 1) {
            return result.put(
                "status",
                "multiple-id-matches"
            )
        }

        val employee = employees.first()

        val vertical = verticalLines(
            bitmap,
            employee
        )

        result.put(
            "verticalLines",
            vertical.size
        )

        val grid = findGrid(
            vertical,
            employee,
            allTokens,
            expectedDays
        ) ?: return result.put(
            "status",
            "grid-not-verified"
        )

        result.put(
            "headerAnchors",
            grid.anchors
        )

        val horizontal = horizontalLines(
            bitmap,
            employee.left.roundToInt(),
            grid.borders.last(),
            employee
        )

        val rowTop = horizontal
            .filter { it < employee.y }
            .maxOrNull()

        val rowBottom = horizontal
            .filter { it > employee.y }
            .minOrNull()

        if (
            rowTop == null ||
            rowBottom == null ||
            rowBottom - rowTop <
                employee.height * 0.8 ||
            rowBottom - rowTop >
                employee.height * 2.8 ||
            employee.top < rowTop - 3 ||
            employee.bottom > rowBottom + 3
        ) {
            return result.put(
                "status",
                "employee-row-not-verified"
            )
        }

        val detectedName = allTokens
            .filter {
                it.y > rowTop &&
                it.y < rowBottom &&
                it.right <= employee.left + 2
            }
            .sortedBy { it.left }
            .joinToString(" ") { it.text }

        val slots = JSONArray()

        for (day in 1..expectedDays) {

            val code = readCell(
                bitmap,
                recognizer,
                grid.borders[day - 1],
                rowTop,
                grid.borders[day],
                rowBottom
            )

            slots.put(
                JSONObject()
                    .put("day", day)
                    .put("code", code)
                    .put("uncertain", true)
            )
        }

        return result
            .put("status", "success")
            .put("detectedId", employeeId)
            .put("detectedName", detectedName)
            .put("rowTop", rowTop)
            .put("rowBottom", rowBottom)
            .put("slots", slots)
    }
}
