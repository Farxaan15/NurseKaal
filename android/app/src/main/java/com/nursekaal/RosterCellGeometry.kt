package com.nursekaal

import kotlin.math.abs
import kotlin.math.ceil

/** Geometry only. No OCR strings or employee identities leave the caller. */
object RosterCellGeometry {
    data class Anchor(val day: Int, val x: Double, val y: Double, val height: Double)
    data class Grid(val borders: List<Int?>, val anchors: Int, val pitch: Double, val origin: Double, val score: Double)
    data class Row(val top: Int, val bottom: Int) {
        val height get() = bottom - top
        val center get() = (top + bottom) / 2.0
    }
    fun fit(anchors: List<Anchor>, lines: List<Int>, expected: Int, idLeft: Double, idCenter: Double): Grid? {
        if (expected !in 28..31 || anchors.size > 160 || lines.size > 250) return null
        val ordered = lines.distinct().sorted()
        val required = maxOf(19, ceil(expected * .65).toInt())
        val candidates = mutableMapOf<List<Int?>, Grid>()
        for (a in anchors) for (b in anchors) {
            val span = b.day - a.day
            if (span < expected * .6) continue
            val pitch = (b.x - a.x) / span
            if (pitch < 5 || pitch < maxOf(a.height,b.height)*.7) continue
            val slope = (b.y-a.y)/(b.x-a.x)
            if (abs(slope) > .10) continue
            val origin = a.x - (a.day - 1)*pitch
            val start = origin - pitch/2
            // ID may overlap first date; physical start must still be to its right.
            if (start <= idCenter - pitch*.15 || start <= idLeft) continue
            val inBand = anchors.filter { abs(it.y - (a.y+slope*(it.x-a.x))) <= maxOf(3.0,it.height*.7) }
            val matching = inBand.filter { abs(it.x - (origin+(it.day-1)*pitch)) <= pitch*.22 }
                .groupBy { it.day }.mapNotNull { (_,v) ->
                    if (v.maxOf { it.x } - v.minOf { it.x } > pitch*.15) null
                    else v.minByOrNull { abs(it.x-(origin+(it.day-1)*pitch)) }
                }
            if (matching.any { it.day > expected }) continue
            if (matching.size < required || matching.minOf { it.day } > 3 || matching.maxOf { it.day } < expected-2) continue
            // Allow a small shift between header and row-level physical lines.
            val starts = ordered.filter { abs(it-start)<=pitch*.32 && it>idLeft }
            for (physicalStart in starts) {
                val borders = (0..expected).map { i ->
                    val target = physicalStart+i*pitch
                    val near = ordered.filter { abs(it-target) <= pitch*.24 }.sortedBy { abs(it-target) }
                    if (near.size>1 && abs(near[0]-target)+pitch*.10 >= abs(near[1]-target)) null else near.firstOrNull()
                }
                if (borders.first()!=physicalStart || borders.last()==null || borders.count { it!=null } < expected-3) continue
                if (borders.zipWithNext().any { (l,r) -> l!=null && r!=null && (r-l < pitch*.70 || r-l > pitch*1.30) }) continue
                val error = matching.sumOf { abs(it.x-(origin+(it.day-1)*pitch))/pitch }
                val score = matching.size*10.0+borders.count { it!=null }-error-abs(physicalStart-start)/pitch
                val candidate = Grid(borders,matching.size,pitch,origin,score)
                val old = candidates[borders]
                if (old==null || old.score<score) candidates[borders]=candidate
            }
        }
        val sorted=candidates.values.sortedByDescending { it.score }
        val best=sorted.firstOrNull() ?: return null
        // Competing start/column boundaries must not silently shift the roster.
        if (sorted.drop(1).any { other -> best.score-other.score<2.0 && best.borders.zip(other.borders).any { (l,r) -> l!=null && r!=null && abs(l-r)>best.pitch*.14 } }) return null
        return best
    }
    fun seedRow(lines: List<Int>, y: Double, tokenHeight: Double): Row? {
        val top=lines.filter { it<y }.maxOrNull() ?: return null
        val bottom=lines.filter { it>y }.minOrNull() ?: return null
        return Row(top,bottom).takeIf { it.height>=tokenHeight*.70 && it.height<=tokenHeight*2.8 && y-top>it.height*.18 && bottom-y>it.height*.18 }
    }
    fun followRow(lines: List<Int>, previous: Row, seed: Row): Row? {
        val pairs=lines.sorted().zipWithNext().map { Row(it.first,it.second) }.filter {
            it.height>=seed.height*.72 && it.height<=seed.height*1.30 &&
                abs(it.top-previous.top)<=seed.height*.30 && abs(it.bottom-previous.bottom)<=seed.height*.30 &&
                abs(it.center-seed.center)<=seed.height*.65
        }
        return pairs.singleOrNull()
    }
    // Text within a narrow cell may itself create horizontal peaks. The wider
    // verified row supplies the expected top/bottom; interior glyphs are not borders.
    fun confirmCellRow(lines: List<Int>, row: Row): Row? {
        fun near(y: Int): Int? {
            val matches = lines.distinct().filter { abs(it-y)<=row.height*.20 }.sortedBy { abs(it-y) }
            if (matches.size>1 && abs(matches[0]-y)==abs(matches[1]-y)) return null
            return matches.firstOrNull()
        }
        val top=near(row.top) ?: return null
        val bottom=near(row.bottom) ?: return null
        return Row(top,bottom).takeIf { it.height>=row.height*.75 && it.height<=row.height*1.25 }
    }
}
