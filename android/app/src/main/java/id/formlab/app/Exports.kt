package id.formlab.app

import android.content.Context
import android.graphics.*
import android.graphics.pdf.PdfDocument
import android.os.*
import android.print.*
import java.io.*
import kotlin.math.*

internal fun generate(context:Context,file:File,type:String,w:Workout,opt:Options,index:Int,progress:(Int)->Unit) {
    when(type) {
        "webm","mp4" -> movie(context,file,type,w,opt,progress)
        "gif" -> file.outputStream().buffered().use { gif(it,w,opt,index,progress) }
        "pdf" -> file.outputStream().use { pdf(it,w,opt) }
        "csv" -> file.bufferedWriter().use { out ->
            out.appendLine("Nomor;Satuan;Sisi;Mulai;Akhir;Sudut;Lutut;Kemiringan badan;Skor;Grade;Saran;Sinyal pose (%);Target;Pribadi;Estimasi 3D;Set;Rentang (derajat);Laju (derajat/dtk);Selisih sisi (derajat);Peringatan")
            w.reps.forEachIndexed { i,r ->
                val read=w.peak(r)
                fun angle(key:String)=if(read.n(key)<0) "" else read.s(key)
                out.appendLine(listOf(i+1,w.report.s("Unit"),r.s("Side"),r.s("Start"),r.s("End"),
                    r.s("Angle"),angle("Knee"),angle("Back"),r.scoreText(),r.s("Grade"),r.s("Cue"),
                    r.s("Confidence"),r.s("Target"),if(w.hold) "" else if(r.optBoolean("Personal")) "Ya" else "Tidak",
                    r.s("Angle3D"),r.s("Set"),if(w.hold) "" else r.s("Arc"),
                    if(w.hold) "" else r.s("Speed"),r.s("Gap"),
                    when { r.optBoolean("Decline")->"Skor turun"; r.optBoolean("Slowdown")->"Rentang dan laju turun";else->"" }).joinToString(";"))
            }
        }
        else -> error("Format tidak didukung")
    }
}

private fun pdf(out:OutputStream,w:Workout,opt:Options,ranges:Array<out PageRange>?=null) {
    val pen=Paint(Paint.ANTI_ALIAS_FLAG)
    val doc=PdfDocument()
    try {
        val pages=max(1,(w.reps.size+13)/14)
        for(page in 0 until pages) {
            if(ranges!=null && ranges.none {page in it.start..it.end}) continue
            val p=doc.startPage(PdfDocument.PageInfo.Builder(595,842,page+1).create())
            fun line(s:String,y:Int,size:Int=11,bold:Boolean=false) {
                pen.textSize=size.toFloat()
                pen.isFakeBoldText=bold
                pen.color=0xff14231e.toInt()
                p.canvas.drawText(s,36f,y.toFloat(),pen)
            }
            line("Formlab    /    ${w.rule.s("Name")}",54,20,true)
            line(opt.profile.take(36)+"    ·    ${w.duration.time()}    ·    ${w.data.n("kg").fmt()} kg",82)
            line("${w.report.scoreText()} / 100    ·    Grade ${w.report.s("Grade")}    ·    ${w.reps.size} ${w.report.s("Unit")}",110,16,true)
            line("${w.report.i("Visible")} dari ${w.frames.size} sampel terlihat.    "+w.rule.s("Cue"),133)
            velocity(w,opt.marks,opt.cm.toDouble())?.let { line("Kecepatan 2D %.2f m/s".format(it),150) }
            if(w.reps.isEmpty()) line(w.report.s("Hint"),193)
            w.reps.drop(page*14).take(14).forEachIndexed { i,r ->
                val read=w.peak(r)
                val y=180+43*i
                line("#${page*14+i+1}   ${r.s("Side")}     ${r.scoreText()} ${r.s("Grade")}     ${(r.n("End")-r.n("Start")).fmt()} dtk     Sudut ${r.n("Angle").degree()}     Lutut ${read.n("Knee").degree()}     Badan ${read.n("Back").degree()}",y,11,true)
                line(r.s("Cue"),y+16)
            }
            line("Estimasi kamera 2D     ·     Halaman ${page+1} / $pages",804)
            doc.finishPage(p)
        }
        doc.writeTo(out)
    } finally { doc.close() }
}

internal fun printSession(a:MainActivity,w:Workout) {
    val options=Options(marks=a.marks,cm=a.cm.toIntOrNull() ?: 45,profile=a.profile)
    a.getSystemService(PrintManager::class.java).print("Formlab",object:PrintDocumentAdapter(){
        override fun onLayout(oldAttributes:PrintAttributes?,newAttributes:PrintAttributes,cancellationSignal:CancellationSignal,
                              callback:LayoutResultCallback,extras:Bundle?) {
            if(cancellationSignal.isCanceled) callback.onLayoutCancelled()
            else callback.onLayoutFinished(PrintDocumentInfo.Builder("Formlab.pdf")
                .setPageCount(maxOf(1,(w.reps.size+13)/14)).build(),true)
        }
        override fun onWrite(pages:Array<out PageRange>,destination:ParcelFileDescriptor,
                             cancellationSignal:CancellationSignal,callback:WriteResultCallback) {
            Thread {
                try {
                    ParcelFileDescriptor.AutoCloseOutputStream(destination).use { pdf(it,w,options,pages) }
                    if(cancellationSignal.isCanceled) callback.onWriteCancelled() else callback.onWriteFinished(pages)
                } catch(_:Exception) { callback.onWriteFailed("Tidak dapat mencetak laporan.") }
            }.start()
        }
    },null)
}

// GIF89a, 3:3:2 global palette. Reset LZW before reaching the 10-bit code width.
private fun gif(out:OutputStream,w:Workout,opt:Options,index:Int,progress:(Int)->Unit) {
    val rep=w.reps[index]
    val width=min(400,(400*w.ratio).roundToInt())
    val height=(width/w.ratio).roundToInt()
    val image=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
    val canvas=Canvas(image)
    val pixels=IntArray(width*height)
    fun word(n:Int){ out.write(n); out.write(n shr 8) }
    fun bytes(vararg codes:Int){ codes.forEach { out.write(it) } }
    out.write("GIF89a".toByteArray())
    word(width); word(height); bytes(247,0,0)
    repeat(256){bytes((it shr 5)*255/7,((it shr 2) and 7)*255/7,(it and 3)*85)}
    bytes(33,255,11); out.write("NETSCAPE2.0".toByteArray()); bytes(3,1,0,0,0)
    val duration=max(.1,rep.n("End")-rep.n("Start"))
    val count=ceil(duration*10).toInt().coerceIn(2,100)
    repeat(count) { frame ->
        progress(frame*100/count)
        canvas.drawColor(0xff14231e.toInt())
        canvas.pose(w,rep.n("Start")+frame*duration/count,width.toFloat(),height.toFloat(),opt.copy(visible=true))
        image.getPixels(pixels,0,width,0,0,width,height)
        bytes(33,249,4,0); word(max(2,(100*duration/count).roundToInt())); bytes(0,0,44)
        word(0); word(0); word(width); word(height); bytes(0,8)
        val stream=ByteArrayOutputStream()
        var acc=0; var bits=0
        fun code(v:Int) {
            acc=acc or (v shl bits); bits+=9
            while(bits>=8) { stream.write(acc); acc=acc shr 8; bits-=8 }
        }
        var ix=0
        while(ix<pixels.size) {
            code(256)
            repeat(min(250,pixels.size-ix)) {
                val c=pixels[ix++]
                code(((c shr 16) and 224) or ((c shr 11) and 28) or ((c shr 6) and 3))
            }
        }
        code(257)
        if(bits>0) stream.write(acc)
        val raw=stream.toByteArray()
        for(i in raw.indices step 255) {
            val n=min(255,raw.size-i)
            out.write(n); out.write(raw,i,n)
        }
        out.write(0)
    }
    image.recycle()
    out.write(59)
}
