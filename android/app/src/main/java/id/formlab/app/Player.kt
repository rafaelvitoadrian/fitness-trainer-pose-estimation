package id.formlab.app

import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.view.Surface
import android.view.TextureView
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import kotlin.math.*

@Composable
internal fun Video(a:MainActivity,w:Workout?, modifier:Modifier) {
    // A texture is the decoder target only. Pose, timeline and controls are Compose layers.
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    var ready by remember { mutableStateOf(false) }
    val guide=w==null
    var guidePlaying by remember { mutableStateOf(false) }
    var guideTime by remember { mutableFloatStateOf(0f) }
    val playing=if(guide) guidePlaying else a.playing
    val speed=if(guide) 1f else a.rate
    fun toggle() {
        if(guide) guidePlaying=!guidePlaying
        else if(a.playing) a.playing=false else a.play()
    }
    val texture=remember { TextureView(a) }
    DisposableEffect(texture) {
        val listener=object:TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(s:SurfaceTexture,width:Int,height:Int) {
                val p=MediaPlayer()
                player=p
                p.setOnPreparedListener { if(player===p) ready=true }
                p.setOnCompletionListener {
                    if(guide) { guidePlaying=false; guideTime=0f }
                    else { a.playing=false; a.cursor=w!!.duration }
                }
                p.setOnErrorListener { _,_,_ -> ready=false; a.toast("Video tidak terbaca. Pose tetap tersedia."); true }
                try {
                    val surface=Surface(s)
                    p.setSurface(surface)
                    surface.release()
                    p.setVolume(0f,0f)
                    if(w?.video!=null) p.setDataSource(a,w.video)
                    else a.assets.openFd(if(guide) "panduan.mp4" else "sample.mp4").use {
                        p.setDataSource(it.fileDescriptor,it.startOffset,it.length)
                    }
                    p.prepareAsync()
                } catch(_:Exception) { a.toast("Tidak dapat memutar video.") }
            }
            override fun onSurfaceTextureSizeChanged(s:SurfaceTexture,width:Int,height:Int) {}
            override fun onSurfaceTextureUpdated(s:SurfaceTexture) {}
            override fun onSurfaceTextureDestroyed(s:SurfaceTexture):Boolean {
                ready=false; player?.release(); player=null; return true
            }
        }
        texture.surfaceTextureListener=listener
        texture.surfaceTexture?.let { listener.onSurfaceTextureAvailable(it,texture.width,texture.height) }
        onDispose { texture.surfaceTextureListener=null; player?.release(); player=null }
    }
    LaunchedEffect(ready,player,playing,speed,if(playing) null else if(guide) guideTime else a.cursor) {
        val p=player ?: return@LaunchedEffect
        if(!ready) return@LaunchedEffect
        try {
            if(!playing && p.isPlaying) p.pause()
            val t=if(guide) guideTime.toDouble() else a.cursor
            p.seekTo((t*1000).toLong(),MediaPlayer.SEEK_CLOSEST)
            if(playing) {
                p.playbackParams=p.playbackParams.setSpeed(speed)
                p.start()
                while(playing && p===player && ready) {
                    delay(40)
                    if(p!==player || !ready) break
                    val now=p.currentPosition/1000.0
                    if(guide) guideTime=now.toFloat()
                    else if(now>=a.until) { a.cursor=a.until; a.playing=false; break }
                    else a.cursor=min(w!!.duration,now)
                }
            }
        } catch(_:Exception) { if(guide) guidePlaying=false else a.playing=false }
    }
    AndroidView(factory={texture}, modifier=modifier)
    if(guide) Row(verticalAlignment=Alignment.CenterVertically) {
        TextButton(onClick=::toggle){ Text(if(guidePlaying) "Jeda" else "Putar panduan") }
        if(ready) Slider(guideTime,{guidePlaying=false; guideTime=it},Modifier.weight(1f),
            valueRange=0f..max(1f,(player?.duration ?: 0)/1000f))
    }
}

@Composable
internal fun Player(a:MainActivity,w:Workout) = key(w,a.fullscreen) {
    val hasVideo=w.sample || w.video!=null
    if(!hasVideo) LaunchedEffect(w,a.playing,a.rate) {
        if(a.playing) {
            val start=System.nanoTime()
            val from=a.cursor
            while(a.playing) {
                a.cursor=minOf(a.until,w.duration,from+(System.nanoTime()-start)*1e-9*a.rate)
                if(a.cursor>=min(a.until,w.duration)) a.playing=false
                delay(32)
            }
        }
    }
    fun toggle() { if(a.playing) a.playing=false else a.play() }
    val full=a.fullscreen
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(if(full) 0.dp else 20.dp)).background(Ink),
        horizontalAlignment=Alignment.CenterHorizontally) {
        Box(if(full) Modifier.weight(1f).fillMaxWidth() else Modifier.fillMaxWidth().heightIn(max=460.dp),
            contentAlignment=Alignment.Center) {
            Box(Modifier.aspectRatio(w.ratio.toFloat()).clip(RoundedCornerShape(2.dp))) {
                if(hasVideo) Video(a,w,Modifier.matchParentSize())
                Canvas(Modifier.fillMaxSize().pointerInput(w,a.measure) {
                    detectTapGestures { at ->
                        if(!a.measure) toggle()
                        else if(a.marks.size<34) {
                            a.playing=false
                            a.marks=a.marks+json("x" to at.x/size.width,"y" to at.y/size.height,"t" to a.cursor)
                        }
                    }
                }) {
                    drawContext.canvas.nativeCanvas.pose(w,a.cursor,size.width,size.height,Options(a.visible,a.ghost,a.marks))
                }
            }
        }
        Slider(a.cursor.toFloat(),{a.playing=false; a.chosen=-1; a.cursor=it.toDouble()},
            Modifier.fillMaxWidth().padding(horizontal=16.dp).height(32.dp),
            valueRange=0f..max(.001f,w.duration.toFloat()),
            colors=SliderDefaults.colors(thumbColor=Lime,activeTrackColor=Lime,inactiveTrackColor=Color.Gray))
        Row(Modifier.fillMaxWidth().padding(horizontal=8.dp),verticalAlignment=Alignment.CenterVertically,
            horizontalArrangement=Arrangement.SpaceBetween) {
            PlayerButton(if(a.playing) "Jeda" else "Putar",true,::toggle)
            Text(a.cursor.time()+" / "+w.duration.time(),color=Color.White,style=MaterialTheme.typography.labelMedium)
            PlayerButton("${a.rate.toString().removeSuffix(".0")}×",false) {
                val rates=listOf(1f,.5f,.25f,1.5f,2f,.75f)
                a.rate=rates[(rates.indexOf(a.rate)+1)%rates.size]
            }
            PlayerButton(if(full) "Tutup" else "Penuh",false){ a.fullscreen=!full }
        }
        if(!full) Row(Modifier.fillMaxWidth().padding(horizontal=8.dp),
            horizontalArrangement=Arrangement.SpaceBetween) {
            PlayerButton("Pose",a.visible) {a.visible=!a.visible}
            PlayerButton(listOf("Bandingkan","Sasaran","Rep terbaik")[a.ghost],a.ghost!=0) {
                a.ghost=(a.ghost+1)%3
                if(a.ghost!=0 && w.reps.isNotEmpty() && w.reps.none { a.cursor in it.n("Start")..it.n("End") }) a.jump(0)
                if(a.ghost==2 && w.reps.groupBy { it.s("Side") }.values.none { it.size>1 }) a.toast("Perlu dua repetisi pada sisi yang sama.")
            }
            PlayerButton("Ukur",a.measure) {a.playing=false; a.measure=!a.measure}
        }
    }
}
@Composable private fun PlayerButton(label:String,active:Boolean,onClick:()->Unit) {
    TextButton(onClick=onClick,contentPadding=PaddingValues(horizontal=7.dp),modifier=Modifier.defaultMinSize(minWidth=48.dp)) {
        Text(label,color=if(active) Lime else Color.White)
    }
}
