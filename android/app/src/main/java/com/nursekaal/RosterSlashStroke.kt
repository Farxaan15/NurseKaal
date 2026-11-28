package com.nursekaal

import kotlin.math.*

/** A single, thin, rising stroke in a physically verified cell. Blank is never OFF. */
object RosterSlashStroke {
    fun detect(gray: DoubleArray, width: Int, height: Int): Boolean {
        if (width < 12 || height < 12 || gray.size != width*height || gray.any { !it.isFinite() }) return false
        // The physical crop has already removed the grid. Inspect nearly all of it,
        // so sparse ink is not cut off by the older detector's large inner margins.
        val mx = max(1, (width*.055).roundToInt())
        val my = max(1, (height*.055).roundToInt())
        val values = ArrayList<Double>()
        for (y in my until height-my) for (x in mx until width-mx) values.add(gray[y*width+x])
        values.sort()
        val bg = values[(values.size*.78).toInt()]
        val low = values[(values.size*.005).toInt()]
        if (bg-low < 25) return false
        val threshold = bg - max(23.0,(bg-low)*.42)
        val points = ArrayList<Pair<Double,Double>>()
        // Normalize both axes to the cell, not the glyph bounding box.
        for (y in my until height-my) for (x in mx until width-mx) {
            if (gray[y*width+x] < threshold) points.add(Pair(x.toDouble()/width,y.toDouble()/height))
        }
        val ratio = points.size.toDouble()/values.size
        if (ratio !in .002.. .19 || points.size<10) return false
        val minX=points.minOf{it.first}; val maxX=points.maxOf{it.first}
        val minY=points.minOf{it.second}; val maxY=points.maxOf{it.second}
        val spanX=maxX-minX; val spanY=maxY-minY
        if (spanX !in .055.. .65 || spanY !in .20.. .90) return false
        val cx=points.map{it.first}.average(); val cy=points.map{it.second}.average()
        if (cx !in .28.. .72 || cy !in .24.. .76) return false
        var xx=0.0; var yy=0.0; var xy=0.0
        for ((x,y) in points) { val dx=x-cx; val dy=y-cy; xx+=dx*dx; yy+=dy*dy; xy+=dx*dy }
        if (xx<=0 || yy<=0 || xy/sqrt(xx*yy)>-.83) return false
        val slope=xy/xx
        if (slope !in -12.0.. -.4) return false
        val norm=sqrt(1+slope*slope)
        val distances=points.map{(x,y)->abs(y-cy-slope*(x-cx))/norm}.sorted()
        // Reject letters, multiple strokes, nearby text and residual borders.
        if (distances[(distances.size*.94).toInt()] > .075 || distances.last()>.105) return false
        val bands=IntArray(6)
        for ((_,y) in points) bands[(((y-minY)/spanY)*6).toInt().coerceIn(0,5)]++
        if (bands.any{it==0}) return false
        return true
    }
}
