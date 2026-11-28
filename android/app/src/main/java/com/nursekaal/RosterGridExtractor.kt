
package com.nursekaal

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Canvas
import android.graphics.Paint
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
        employee: Token,
        aboveOnly: Boolean = false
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
            employee.y.roundToInt() + if (aboveOnly) 0 else radius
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

    // Retry blank/invalid cells with a padded, contrast-enhanced crop. Borders
    // are excluded and the original bitmap is never mutated.
    private fun retryCell(bitmap: Bitmap, recognizer: TextRecognizer,
                          left: Int, top: Int, right: Int, bottom: Int): String {
        val mx = maxOf(1, ((right-left)*.09).roundToInt())
        val my = maxOf(1, ((bottom-top)*.10).roundToInt())
        val w = right-left-2*mx
        val h = bottom-top-2*my
        if (w<3 || h<3 || left+mx<0 || top+my<0 || right-mx>bitmap.width || bottom-my>bitmap.height) return ""
        val pixels = IntArray(w*h)
        bitmap.getPixels(pixels,0,w,left+mx,top+my,w,h)
        // Lighten the local colored background, retaining dark glyphs.
        val gray = pixels.map { (Color.red(it)*.299+Color.green(it)*.587+Color.blue(it)*.114).roundToInt() }
        val sorted = gray.sorted()
        val low = sorted[(sorted.size*.04).toInt()]
        val high = sorted[(sorted.size*.80).toInt()]
        if (high-low<24) return ""
        for (i in pixels.indices) {
            val v = ((gray[i]-low)*255.0/(high-low)).roundToInt().coerceIn(0,255)
            pixels[i] = Color.rgb(v,v,v)
        }
        val normalized = Bitmap.createBitmap(pixels,w,h,Bitmap.Config.ARGB_8888)
        var enlarged: Bitmap? = null
        var padded: Bitmap? = null
        try {
            val scale = (120.0/h).coerceIn(1.0,6.0)
            val scaled = Bitmap.createScaledBitmap(normalized,(w*scale).roundToInt(),(h*scale).roundToInt(),true)
            enlarged = scaled
            val target = Bitmap.createBitmap(scaled.width+32,scaled.height+32,Bitmap.Config.ARGB_8888)
            padded = target
            target.eraseColor(Color.WHITE)
            Canvas(target).drawBitmap(scaled,16f,16f,Paint(Paint.FILTER_BITMAP_FLAG))
            val text = Tasks.await(recognizer.process(InputImage.fromBitmap(target,0))).text
                .trim().replace(Regex("[\\s]+"), "")
            return ShiftSymbolDetector.recoverShiftCode(scaled, text)
        } finally {
            padded?.recycle()
            if (enlarged != null && enlarged !== normalized) enlarged.recycle()
            normalized.recycle()
        }
    }

    private fun validRecoveryCode(code: String): Boolean =
        code.matches(Regex("(?:[A-Za-z][A-Za-z0-9]{0,11}|/|[0-9]{1,2}[A-Za-z][A-Za-z0-9]{0,8})"))

    // A border inferred from a projection must also be visible within the actual row.
    private fun localVertical(bitmap: Bitmap, expected: Int, row: RosterCellGeometry.Row, pitch: Double): Int? {
        val radius = maxOf(2,(pitch*.09).roundToInt())
        val top = row.top + maxOf(1,(row.height*.12).roundToInt())
        val bottom = row.bottom - maxOf(1,(row.height*.12).roundToInt())
        if (top>=bottom || top<0 || bottom>bitmap.height) return null
        val start = (expected-radius).coerceIn(0,bitmap.width-1)
        val end = (expected+radius).coerceIn(start,bitmap.width-1)
        val scores = DoubleArray(end-start+1)
        for (y in top until bottom) for (x in start..end) if (dark(bitmap.getPixel(x,y))) scores[x-start]++
        for (i in scores.indices) scores[i] /= (bottom-top).toDouble()
        val candidates = peaks(scores,.52).map { it+start }
        return candidates.singleOrNull()
    }

    // Second pass: anchor the physical borders independently of an oversized ID token.
    // Re-read the isolated ID before reading ANY shifts. Only measured row/cell bounds are used.
    private fun recoverPhysicalCells(
        bitmap: Bitmap, recognizer: TextRecognizer, allTokens: List<Token>, employee: Token,
        employeeId: String, expected: Int, vertical: List<Int>, result: JSONObject, previousStatus: String
    ): JSONObject {
        val trace = JSONObject().put("version", "11.6").put("previousStatus", previousStatus)
        result.put("cellRecovery", trace)
        fun fail(reason: String): JSONObject {
            trace.put("reason", reason)
            return result.put("status", previousStatus)
        }
        val anchors = allTokens.mapNotNull { t ->
            val day = t.text.trim().takeIf { it.matches(Regex("[0-9]{1,2}")) }?.toIntOrNull()
            if (day == null || day !in 1..31 || t.x <= employee.x || t.y >= employee.y - employee.height) null
            else RosterCellGeometry.Anchor(day, t.x, t.y, t.height)
        }
        trace.put("anchorTokens", anchors.size).put("physicalLines", JSONArray(vertical))
        val regular = RosterCellGeometry.fit(anchors, vertical, expected, employee.left, employee.x)
        // Last employee rows often have whitespace below the table; a projection
        // above the row recovers borders that would otherwise be diluted.
        val above = verticalLines(bitmap, employee, aboveOnly = true)
        val alternate = RosterCellGeometry.fit(anchors, above, expected, employee.left, employee.x)
        if (regular != null && alternate != null && regular.borders.zip(alternate.borders).any { (a,b) ->
                a!=null && b!=null && kotlin.math.abs(a-b)>regular.pitch*.20 }) return fail("competing-physical-grids")
        val useAbove = alternate != null && (regular == null || alternate.borders.count { it!=null } > regular.borders.count { it!=null })
        val grid = (if (useAbove) alternate else regular) ?: return fail("no-physical-grid")
        val chosenLines = if (useAbove) above else vertical
        trace.put("projection",if (useAbove) "above-row" else "centered").put("physicalLines",JSONArray(chosenLines))
        trace.put("anchors", grid.anchors).put("pitch", grid.pitch)
            .put("borders", JSONArray(grid.borders.map { it ?: JSONObject.NULL }))
        val start = grid.borders.first() ?: return fail("missing-first-border")
        // The previous physical border is the ID column's left edge.
        val idLeft = chosenLines.filter { it < start && it <= employee.left }.maxOrNull()
            ?: return fail("missing-id-border")
        if (start-idLeft < grid.pitch*.7 || start-idLeft > grid.pitch*4.5) return fail("id-cell-width")
        val horizontal = horizontalLines(bitmap, idLeft+2, start-2, employee)
        val row = RosterCellGeometry.seedRow(horizontal, employee.y, employee.height)
            ?: return fail("id-row-not-verified")
        trace.put("idRow", JSONArray(listOf(row.top,row.bottom)))
        val isolated = try { readCell(bitmap, recognizer, idLeft, row.top, start, row.bottom) }
            catch (_: Exception) { "" }
        // Retry only if the first read is empty/non-numeric; a conflicting numeric ID is not overridden.
        val retriedId = if (isolated.isBlank() || !isolated.matches(Regex("[0-9]+"))) {
            try { retryCell(bitmap, recognizer, idLeft, row.top, start, row.bottom) } catch (_: Exception) { "" }
        } else ""
        val idVerified = isolated.trim() == employeeId || retriedId.trim() == employeeId
        trace.put("isolatedIdVerified", idVerified)
        if (!idVerified) {
            val conflicting = listOf(isolated,retriedId).any { it.matches(Regex("[0-9]+")) && it != employeeId }
            return fail(if (conflicting) "isolated-id-conflict" else "isolated-id-not-verified")
        }
        val slots = JSONArray()
        val recovered = JSONArray()
        val missing = JSONArray()
        val rowGeometry = JSONArray()
        var previous = row
        var lost = 0
        val name = allTokens.filter { it.y>row.top && it.y<row.bottom && it.right<=idLeft+2 }
            .sortedBy { it.left }.joinToString(" ") { it.text }
        for (day in 1..expected) {
            val left = grid.borders[day-1]
            val right = grid.borders[day]
            var code = ""
            var reason = "missing-border"
            if (left != null && right != null && lost <= 2) {
                // Measure horizontal lines locally over up to three neighboring cells.
                // This follows scan skew, rather than projecting the whole row as flat.
                val windowLeft = grid.borders.getOrNull(maxOf(0,day-2)) ?: left
                val windowRight = grid.borders.getOrNull(minOf(expected,day+1)) ?: right
                val localLines = horizontalLines(bitmap, windowLeft+2, windowRight-2, employee)
                val local = RosterCellGeometry.followRow(localLines, previous, row)
                if (local != null) {
                    previous = local
                    lost = 0
                    // Check actual borders within the row, not just global projections.
                    val cellLines = horizontalLines(bitmap, left+2, right-2, employee)
                    val cellRow = RosterCellGeometry.confirmCellRow(cellLines, local)
                    if (cellRow != null && kotlin.math.abs(cellRow.center-local.center)<=row.height*.22) {
                        val actualLeft = localVertical(bitmap,left,cellRow,grid.pitch)
                        val actualRight = localVertical(bitmap,right,cellRow,grid.pitch)
                        if (actualLeft != null && actualRight != null && actualRight-actualLeft>=grid.pitch*.65) {
                            reason = "unreadable"
                            code = try { readCell(bitmap, recognizer, actualLeft, cellRow.top, actualRight, cellRow.bottom) }
                                catch (_: Exception) { "" }
                            if (!validRecoveryCode(code)) {
                                val retry = try { retryCell(bitmap, recognizer, actualLeft, cellRow.top, actualRight, cellRow.bottom) }
                                    catch (_: Exception) { "" }
                                code = retry
                            }
                            if (!validRecoveryCode(code)) code = ""
                            if (code.isNotBlank()) reason = "read"
                            rowGeometry.put(JSONObject().put("day",day).put("top",cellRow.top).put("bottom",cellRow.bottom))
                        } else reason = "cell-vertical-not-verified"
                    } else reason = "cell-row-not-verified"
                } else { reason = "row-tracking-lost"; lost++ }
            } else if (lost > 2) reason = "row-tracking-lost" else lost++
            if (code.isNotBlank()) recovered.put(day) else missing.put(JSONObject().put("day",day).put("reason",reason))
            slots.put(JSONObject().put("day",day).put("code",code).put("uncertain",true))
        }
        trace.put("recoveredDays",recovered).put("missing",missing).put("rows",rowGeometry)
        if (recovered.length()==0) return fail("no-readable-cells")
        trace.put("reason","success")
        return result.put("status","success").put("detectedId",employeeId).put("detectedName",name)
            .put("headerAnchors",grid.anchors).put("rowTop",row.top).put("rowBottom",row.bottom).put("slots",slots)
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

        if (employee.text.trim() != employeeId) {
            return recoverPhysicalCells(bitmap, recognizer, allTokens, employee, employeeId,
                expectedDays, vertical, result, "attached-id")
        }

        val grid = findGrid(
            vertical,
            employee,
            allTokens,
            expectedDays
        ) ?: return recoverPhysicalCells(bitmap, recognizer, allTokens, employee, employeeId,
            expectedDays, vertical, result, "grid-not-verified")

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
            return recoverPhysicalCells(bitmap, recognizer, allTokens, employee, employeeId,
                expectedDays, vertical, result, "employee-row-not-verified")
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

            var code = try { readCell(
                bitmap,
                recognizer,
                grid.borders[day - 1],
                rowTop,
                grid.borders[day],
                rowBottom
            ) } catch (_: Exception) { "" }
            if (code.isBlank()) {
                code = try { retryCell(bitmap, recognizer, grid.borders[day - 1], rowTop,
                    grid.borders[day], rowBottom) } catch (_: Exception) { "" }
            }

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
