import com.nursekaal.RosterSlashStroke
import kotlin.math.*

fun main() {
    val size=96
    fun raster(bg:Double, ink: (Int,Int)->Boolean)=DoubleArray(size*size){i->if(ink(i%size,i/size))30.0 else bg}
    fun checkCase(name:String, expected:Boolean, image:DoubleArray) {
        check(RosterSlashStroke.detect(image,size,size)==expected){"Failed: $name"}
        println("PASS $name")
    }
    for(bg in listOf(180.0,220.0,245.0)){
        checkCase("thin slash on $bg",true,raster(bg){x,y->y in 20..76 && abs(x-(63-(y-20)*.34))<1.5})
        checkCase("bold slash on $bg",true,raster(bg){x,y->y in 12..84 && abs(x-(61-(y-12)*.28))<4})
        checkCase("blank $bg",false,raster(bg){_,_->false})
    }
    checkCase("vertical line",false,raster(230.0){x,y->x in 46..50&&y in 10..85})
    checkCase("backslash",false,raster(230.0){x,y->y in 12..84&&abs(x-(33+(y-12)*.4))<3})
    checkCase("N",false,raster(230.0){x,y->y in 18..78&&(x in 30..35||x in 61..66||abs(x-(33+(y-18)*.5))<3)})
    checkCase("7",false,raster(230.0){x,y->(y in 18..23&&x in 24..67)||(y in 18..78&&abs(x-(65-(y-18)*.45))<3)})
    checkCase("X",false,raster(230.0){x,y->y in 18..78&&(abs(x-(65-(y-18)*.5))<3||abs(x-(35+(y-18)*.5))<3)})
    checkCase("border",false,raster(230.0){x,y->x in 3..7||y in 3..7})
}
