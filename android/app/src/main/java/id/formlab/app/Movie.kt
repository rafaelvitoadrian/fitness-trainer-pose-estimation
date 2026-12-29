package id.formlab.app

import android.content.Context
import android.graphics.*
import android.media.*
import java.io.File
import kotlin.math.*

// Supply explicit timestamps instead of recording the screen in real time.
internal fun movie(context:Context,file:File,type:String,w:Workout,opt:Options,progress:(Int)->Unit) {
    val webm=type=="webm"
    val mime=if(webm) MediaFormat.MIMETYPE_VIDEO_VP8 else MediaFormat.MIMETYPE_VIDEO_AVC
    val width=(min(720.0,720*w.ratio)/16).roundToInt()*16
    val height=(width/w.ratio/16).roundToInt()*16
    val fps=12
    val count=max(1,ceil(w.duration*fps).toInt())
    val format=MediaFormat.createVideoFormat(mime,width,height).apply {
        setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        setInteger(MediaFormat.KEY_BIT_RATE,1600000)
        setInteger(MediaFormat.KEY_FRAME_RATE,fps)
        setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,1)
    }
    val rgb=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
    val pixels=IntArray(width*height)
    val canvas=Canvas(rgb)
    val brush=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    val video=MediaMetadataRetriever()
    val codec=MediaCodec.createEncoderByType(mime)
    var output:MediaMuxer?=null
    try {
        if(w.sample) context.assets.openFd("sample.mp4").use {
            video.setDataSource(it.fileDescriptor,it.startOffset,it.length)
        } else video.setDataSource(context,requireNotNull(w.video))
        val mux=MediaMuxer(file.path,if(webm) MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM else MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        output=mux
        codec.configure(format,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE)
        codec.start()
        val info=MediaCodec.BufferInfo()
        var track=-1
        var frame=0
        var idle=0
        while(true) {
            check(idle++<1000)
            val input=if(frame<=count) codec.dequeueInputBuffer(10000) else -1
            if(input>=0) {
                idle=0
                val pts=frame*1000000L/fps
                if(frame==count) codec.queueInputBuffer(input,0,0,pts,MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                else {
                    progress(frame*100/count)
                    val t=pts/1000000.0
                    val bitmap=requireNotNull(video.getScaledFrameAtTime(pts,MediaMetadataRetriever.OPTION_CLOSEST,width,height))
                    canvas.drawBitmap(bitmap,null,Rect(0,0,width,height),brush)
                    bitmap.recycle()
                    canvas.pose(w,t,width.toFloat(),height.toFloat(),opt)
                    val past=w.reps.takeWhile { it.n("End")<=t }
                    val grade=past.lastOrNull()?.let { it.scoreText()+" "+it.s("Grade") } ?: "—"
                    brush.color=0xe114231e.toInt()
                    canvas.drawRect(0f,0f,width.toFloat(),36f,brush)
                    brush.color=0xffc1fa50.toInt()
                    brush.textSize=min(18f,width/17f)
                    canvas.drawText("Formlab   ·   ${past.size} ${w.report.s("Unit")}   ·   $grade",8f,25f,brush)
                    rgb.getPixels(pixels,0,width,0,0,width,height)
                    yuv(pixels,requireNotNull(codec.getInputImage(input)),width,height)
                    codec.queueInputBuffer(input,0,width*height*3/2,pts,0)
                }
                frame++
            }
            val index=codec.dequeueOutputBuffer(info,if(frame>count) 10000 else 0)
            if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                track=mux.addTrack(codec.outputFormat)
                mux.start()
            } else if(index>=0) {
                idle=0
                if(info.size>0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG==0)
                    mux.writeSampleData(track,requireNotNull(codec.getOutputBuffer(index)),info)
                codec.releaseOutputBuffer(index,false)
                if(info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM!=0) break
            }
        }
        mux.stop()
    } finally {
        codec.release()
        output?.release()
        video.release()
        rgb.recycle()
    }
}

private fun yuv(rgb:IntArray,image:Image,w:Int,h:Int) {
    val planes=image.planes
    val y=planes[0]; val u=planes[1]; val v=planes[2]
    val yb=y.buffer; val ub=u.buffer; val vb=v.buffer
    val ys=y.rowStride; val us=u.rowStride; val vs=v.rowStride
    val yp=y.pixelStride; val up=u.pixelStride; val vp=v.pixelStride
    for(j in 0 until h) for(i in 0 until w) {
        val c=rgb[j*w+i]
        val r=c shr 16 and 255; val g=c shr 8 and 255; val b=c and 255
        yb.put(j*ys+i*yp,(((66*r+129*g+25*b+128) shr 8)+16).toByte())
        if(i%2==0 && j%2==0) {
            ub.put(j/2*us+i/2*up,(((-38*r-74*g+112*b+128) shr 8)+128).toByte())
            vb.put(j/2*vs+i/2*vp,(((112*r-94*g-18*b+128) shr 8)+128).toByte())
        }
    }
}
