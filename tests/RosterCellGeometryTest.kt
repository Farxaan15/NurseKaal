import com.nursekaal.RosterCellGeometry as G

fun main() {
    val points = listOf(2 to 1164.5,3 to 1232.5,6 to 1434.5,7 to 1499.5,8 to 1564.5,9 to 1632.5,12 to 1828.5,13 to 1899.5,14 to 1967.5,15 to 2032.5,16 to 2097.5,17 to 2164.5,18 to 2231.5,19 to 2294.5,20 to 2369.5,21 to 2434.5,22 to 2498.5,23 to 2567.0,24 to 2633.0,25 to 2709.0,25 to 2775.0,27 to 2838.0,28 to 2904.0,29 to 2971.0,30 to 3037.5,31 to 3102.0)
    val anchors=points.map { G.Anchor(it.first,it.second,699.0,28.0) }
    val lines=listOf(900)+(0..31).map { (1065+it*66.84).toInt() }+listOf(3225,3320)
    val grid=G.fit(anchors,lines,31,932.0,1022.0) ?: error("Observed headers with synthetic borders rejected")
    check(grid.anchors>=24 && grid.borders.first()==1065 && grid.borders.size==32)
    println("PASS: observed header positions, attached ID, duplicate 25, 31 physical date cells")
    check(G.fit(anchors,lines.filter { it!=lines[8] },31,932.0,1022.0)?.borders?.get(7)==null)
    println("PASS: missing physical boundary remains unknown")
    check(G.fit(anchors,lines,30,932.0,1022.0)==null)
    println("PASS: 31-day grid cannot be used for 30-day month")
    check(G.fit(anchors.take(10),lines,31,932.0,1022.0)==null)
    println("PASS: weak header evidence rejected")
    val row=G.seedRow(listOf(2267,2318,2340,2391,2442),2367.5,39.0)!!
    check(row.top==2340 && row.bottom==2391)
    check(G.followRow(listOf(2284,2335,2386,2437),row,row)==G.Row(2335,2386))
    println("PASS: follows modest scan tilt")
    check(G.followRow(listOf(2284,2335),row,row)==null)
    println("PASS: cannot jump to adjacent employee")
    check(G.followRow(listOf(2340,2360,2391),row,row)==null)
    println("PASS: ambiguous row border cannot authorize crop")
    // Pixel projections from the supplied page image; no OCR or staff text in fixture.
    val imageBorders=listOf(322,343,364,385,406,427,448,469,490,511,532,553,574,595,616,637,658,679,700,720,741,762,783,804,825,845,866,887,908,929,950,971)
    val imageAbove=listOf(40,79,84,91,104,270,322,343,364,385,406,427,448,469,490,511,532,553,574,595,616,637,658,679,700,720,741,762,783,803,825,845,866,887,908,929,950,971,1002,1035,1068)
    val imageCentral=listOf(39,80,270,321,343,364,385,406,427,448,469,490,511,533,553,574,595,616,637,658,679,700,721,741,762,783,804,825,846,867,888,929,950,1002,1035,1068)
    val missingHeaders=setOf(1,4,5,10,11)
    // Header positions are the measured physical column centers, with the logged
    // missing/duplicate OCR label pattern. Not Android OCR output.
    val imageAnchors=(1..31).filter { it !in missingHeaders }.map { day ->
        G.Anchor(if(day==26)25 else day,(imageBorders[day-1]+imageBorders[day])/2.0,120.0,8.0)
    }
    check(G.fit(imageAnchors,imageCentral,31,280.0,308.0)==null)
    val imageGrid=G.fit(imageAnchors,imageAbove,31,280.0,308.0)!!
    check(imageGrid.borders.zip(imageBorders).all { (a,b) -> a!=null && kotlin.math.abs(a-b)<=1 })
    println("PASS: above-row projection restores all 32 physical borders on supplied image")
    val localLines=listOf(listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(615,631,647),listOf(615,631,647),listOf(615,631,647),listOf(615,631,647),listOf(615,626,630,647),listOf(615,626,630,647),listOf(615,626,630,646),listOf(615,626,630,646),listOf(614,626,630,646),listOf(614,626,630,646),listOf(614,626,630,646),listOf(614,626,630,646),listOf(614,625,629,645),listOf(614,625,629,645),listOf(614,625,629,645),listOf(613,625,629,645),listOf(613,624,629,645),listOf(613,624,629,645),listOf(613,624,629,645),listOf(613,624,628,645),listOf(613,624,628,644),listOf(613,624,628,644))
    val cellLines=listOf(listOf(616,632,639,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,632,648),listOf(616,628,632,648),listOf(616,625,632,648),listOf(616,632,648),listOf(616,632,648),listOf(615,631,639,643,647),listOf(615,631,647),listOf(615,631,647),listOf(615,627,631,647),listOf(615,627,630,647),listOf(615,626,630,638,643,647),listOf(615,626,630,646),listOf(615,626,630,646),listOf(614,626,630,646),listOf(614,626,630,637,641,646),listOf(614,624,626,630,646),listOf(614,630,646),listOf(614,625,629,645),listOf(614,625,629,645),listOf(614,625,629,645),listOf(613,625,629,645),listOf(613,624,629,645),listOf(613,624,629,645),listOf(613,623,625,629,645),listOf(613,624,628,645),listOf(613,624,628,644),listOf(613,624,628,644))
    val imageSeed=G.seedRow(listOf(616,632,648),640.0,12.0)!!
    var last=imageSeed
    var validCells=0
    for (i in 0..30) {
        val r=G.followRow(localLines[i],last,imageSeed) ?: continue
        last=r
        if (G.confirmCellRow(cellLines[i],r)!=null) validCells++
    }
    check(validCells>=27)
    println("PASS: $validCells/31 cell horizontal geometries on supplied image (not OCR)")
    check(G.confirmCellRow(listOf(616,632,639,648),G.Row(632,648))==G.Row(632,648))
    println("PASS: internal text peaks do not split verified physical row")
}
