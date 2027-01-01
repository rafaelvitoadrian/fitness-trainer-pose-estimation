package id.formlab.app

import android.graphics.*
import org.json.JSONObject
import org.json.JSONArray
import kotlin.math.*

internal data class Options(val visible:Boolean=true,val ghost:Int=0,val marks:List<JSONObject> = emptyList(),
    val cm:Int=45,val profile:String="Atlet")
private val bones=listOf(11 to 12,11 to 13,13 to 15,12 to 14,14 to 16,11 to 23,12 to 24,
    23 to 24,23 to 25,24 to 26,25 to 27,26 to 28,27 to 31,28 to 32)
private fun joint(name:String)=when(name) {
    "knee"->listOf(23,25,27,31)
    "hip","bridge"->listOf(11,23,25,27,31)
    "line"->listOf(11,23,27,31)
    "raise"->listOf(23,11,13,15)
    "ankle"->listOf(25,27,31)
    else->listOf(11,13,15)
}
private fun JSONArray.coords()=Array(length()) { i ->
    val point=getJSONArray(i)
    DoubleArray(4) { point.optDouble(it,0.0) }
}
private fun guide(w:Workout,t:Double,kind:Int):Array<DoubleArray>? {
    val rep=w.reps.find { t in it.n("Start")..it.n("End") } ?: return null
    val points=w.points(t).coords()
    if(points.size!=33) return null
    if(kind==2) {
        val best=w.reps.filter { it!==rep && it.s("Side")==rep.s("Side") }.maxByOrNull { it.i("Score") } ?: return null
        val u=(t-rep.n("Start"))/max(.01,rep.n("End")-rep.n("Start"))
        val other=w.points(best.n("Start")+u*(best.n("End")-best.n("Start"))).coords()
        if(other.size!=33) return null
        val dx=points[23][0]-other[23][0]; val dy=points[23][1]-other[23][1]
        other.forEach { it[0]+=dx; it[1]+=dy }
        return other
    }
    val name=w.rule.s("Joint")
    val limb=joint(name)
    val phase=if(t<=rep.n("Peak")) (t-rep.n("Start"))/max(.01,rep.n("Peak")-rep.n("Start"))
        else (rep.n("End")-t)/max(.01,rep.n("End")-rep.n("Peak"))
    val ideal=w.rule.n("Ideal")
    val ready=w.rule.n("Ready")
    val angle=if(w.hold) ideal else ready+(ideal-ready)*(1-cos(PI*phase.coerceIn(0.0,1.0)))/2
    for(i in 0..1) {
        if(rep.s("Side")==(if(i==0) "Kanan" else "Kiri") || limb.take(3).any {points[it+i][2]<.5}) continue
        val origin=points[limb[1]+i]
        fun direction(j:Int)=atan2(points[j+i][1]-origin[1],(points[j+i][0]-origin[0])*w.ratio)
        val start=direction(limb[0]); val end=direction(limb[2])
        val target=if(name in listOf("raise","press","bridge","ankle")) 180-angle else angle
        val d=start+(if(sin(end-start)<0) -1 else 1)*Math.toRadians(target)-end
        for(j in limb.drop(2)) {
            val p=points[j+i]
            val x=(p[0]-origin[0])*w.ratio; val y=p[1]-origin[1]
            p[0]=origin[0]+(x*cos(d)-y*sin(d))/w.ratio
            p[1]=origin[1]+x*sin(d)+y*cos(d)
        }
    }
    return points
}
internal fun Canvas.pose(w:Workout,time:Double,width:Float,height:Float,opt:Options,yaw:Double?=null) {
    val brush=Paint(Paint.ANTI_ALIAS_FLAG)
    val scale=max(width,height)/600f
    val lime=0xffc1fa50.toInt()
    val dark=0xe016211c.toInt()
    fun skeleton(points:Array<DoubleArray>,ghost:Boolean) {
        if(points.size!=33) return
        if(yaw!=null) points.forEach { it[0]=.5+(it[0]-.5)*cos(yaw)+it[3]*sin(yaw) }
        fun x(i:Int)=points[i][0].toFloat()*width
        fun y(i:Int)=points[i][1].toFloat()*height
        val tint=if(ghost) 0xff72eaff.toInt() else lime
        brush.strokeCap=Paint.Cap.ROUND
        if(ghost) brush.pathEffect=DashPathEffect(floatArrayOf(scale*5,scale*5),0f)
        bones.forEach { (i,j) ->
            if(points[i][2]<.5 || points[j][2]<.5) return@forEach
            brush.color=dark; brush.strokeWidth=4*scale
            drawLine(x(i),y(i),x(j),y(j),brush)
            brush.color=tint; brush.strokeWidth=2*scale
            drawLine(x(i),y(i),x(j),y(j),brush)
        }
        brush.pathEffect=null
        for(i in 11..32) if(i !in 17..22 && i !in 29..30 && points[i][2]>=.5) {
            brush.color=dark; drawCircle(x(i),y(i),4.5f*scale,brush)
            brush.color=tint; drawCircle(x(i),y(i),3.3f*scale,brush)
        }
        val read=w.readings[w.index(time)]
        if(!ghost && yaw==null && read.optBoolean("Valid")) {
            val j=joint(w.rule.s("Joint"))[1]+if(read.optBoolean("Right")) 1 else 0
            val left=(x(j)+if(x(j)>width/2) 12*scale else -70*scale).coerceIn(0f,max(0f,width-60*scale))
            val top=(y(j)-19*scale).coerceIn(0f,max(0f,height-31*scale))
            brush.color=dark; drawRoundRect(left,top,left+60*scale,top+31*scale,6*scale,6*scale,brush)
            brush.color=lime; brush.textSize=20*scale
            drawText(read.n("Angle").degree(),left+5*scale,top+23*scale,brush)
        }
    }
    if(opt.ghost!=0) guide(w,time,opt.ghost)?.let { skeleton(it,true) }
    if(opt.visible) skeleton(w.points(time).coords(),false)
    opt.marks.forEachIndexed { i,p ->
        brush.color=if(i<2) Color.YELLOW else Color.CYAN
        val x=p.n("x").toFloat()*width; val y=p.n("y").toFloat()*height
        drawCircle(x,y,6*scale,brush)
        if(i==1 || i>2) {
            val last=opt.marks[i-1]
            brush.strokeWidth=3*scale
            drawLine(x,y,last.n("x").toFloat()*width,last.n("y").toFloat()*height,brush)
        }
    }
}
