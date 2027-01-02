package id.formlab.app

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONArray
import java.util.Locale

private val gym = darkColorScheme(
    primary = Color(0xFFC1FA50), onPrimary = Color(0xFF15241F),
    background = Color(0xFF101815), onBackground = Color.White,
    surface = Color(0xFF15241F), onSurface = Color.White, onSurfaceVariant = Color(0xFFD8E1D9)
)
private val links = listOf(11 to 12,11 to 13,13 to 15,12 to 14,14 to 16,11 to 23,12 to 24,
    23 to 24,23 to 25,24 to 26,25 to 27,26 to 28,27 to 31,28 to 32)

@Composable
private fun Skeleton(points: JSONArray, mirror: Boolean, tint:Color) {
    Canvas(Modifier.fillMaxSize()) {
        fun point(index: Int): Offset? {
            val p = points.optJSONArray(index) ?: return null
            if (p.optDouble(2) < .5) return null
            val x = p.getDouble(0).toFloat()
            return Offset((if(mirror) 1-x else x)*size.width, p.getDouble(1).toFloat()*size.height)
        }
        links.forEach { (a,b) ->
            val from=point(a) ?: return@forEach
            val to=point(b) ?: return@forEach
            drawLine(gym.background,from,to,4.dp.toPx(),StrokeCap.Round)
            drawLine(tint,from,to,2.dp.toPx(),StrokeCap.Round)
        }
        for (i in 11..32) {
            if(i in 17..22 || i in 29..30) continue
            val p=point(i) ?: continue
            drawCircle(gym.background,4.dp.toPx(),p)
            drawCircle(tint,3.dp.toPx(),p)
        }
    }
}

@Composable
internal fun CameraScreen(camera: CameraSession) {
    var dismissed by remember(camera){mutableStateOf(0)}
    var show by remember { mutableStateOf(true) }
    LaunchedEffect(camera) { camera.start() }
    MaterialTheme(colorScheme=gym) {
        val stats = camera.stats
        val tint=when(stats.level){"warn"->Color(0xffffab65);"frame"->Color(0xff79dcff);else->gym.primary}
        val controls: @Composable (Modifier) -> Unit = { modifier ->
            Column(modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f,fill=false).verticalScroll(rememberScrollState())) {
                    Text(camera.label,style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                    Text("Set ${stats.set}/${camera.sets}  ·  ${camera.variant.replaceFirstChar { it.uppercase() }}  ·  "+
                        String.format(Locale.ROOT,"%02d:%02d",stats.seconds/60,stats.seconds%60),
                        color=gym.onSurfaceVariant,style=MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(8.dp))
                    val unit = if(camera.hold) "dtk" else "rep"
                    val target = if(camera.hold) camera.goal else camera.goal*camera.sets
                    Text("${stats.count} / $target $unit",color=gym.primary,fontSize=32.sp,
                        lineHeight=39.sp,fontWeight=FontWeight.Bold)
                    Text("Skor ${stats.score}     Sudut ${stats.angle}",color=gym.onSurfaceVariant)
                    Spacer(Modifier.height(8.dp))
                    if(stats.remaining>0){
                        Text("Istirahat · "+stats.remaining+" dtk",color=gym.primary,fontSize=20.sp,fontWeight=FontWeight.Bold)
                    } else if(stats.trendSet>0 && dismissed==stats.trendSet) Text("Lanjutkan sesuai kemampuan.")
                    else Text(stats.hint,Modifier.semantics { liveRegion=LiveRegionMode.Polite },color=tint)
                    if(stats.remaining==0 && stats.trendSet>0 && dismissed!=stats.trendSet)
                        TextButton(onClick={dismissed=stats.trendSet}){Text("Lewati saran")}
                    if(stats.remaining==0)Text("Sinyal pose · "+stats.visibility+"%",color=gym.onSurfaceVariant,fontSize=13.sp)
                    if(stats.detected.isNotEmpty())Text("Terdeteksi · "+stats.detected)
                    if(stats.metrics.isNotEmpty())Text(stats.metrics,fontSize=12.sp,color=gym.onSurfaceVariant)
                }
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick={if(stats.remaining>0)camera.skipRest() else show=!show},modifier=Modifier.weight(1f).heightIn(min=52.dp)
                        .semantics { stateDescription=if(show) "Tampil" else "Tersembunyi" },
                        contentPadding=PaddingValues(8.dp)) {
                        Text(if(stats.remaining>0)"Lewati jeda" else if(show) "Sembunyikan pose" else "Tampilkan pose",color=gym.onSurface)
                    }
                    Button(onClick={camera.stop()},enabled=!camera.stopping,
                        modifier=Modifier.weight(1f).heightIn(min=52.dp),
                        contentPadding=PaddingValues(8.dp)) {
                        Text(if(camera.stopping) "Menyimpan…" else "Selesai")
                    }
                }
            }
        }
        val feed: @Composable (Modifier) -> Unit = { modifier ->
            Box(modifier.background(gym.background),contentAlignment=Alignment.Center) {
                Box(Modifier.aspectRatio(if(camera.portrait) 9f/16f else 16f/9f)) {
                    AndroidView(factory={camera.preview},modifier=Modifier.fillMaxSize())
                    AnimatedVisibility(show, enter=fadeIn(tween(140)), exit=fadeOut(tween(100))){
                        Skeleton(stats.points,camera.front,tint)
                    }
                }
            }
        }
        Surface(Modifier.fillMaxSize(),color=gym.surface) {
            BoxWithConstraints(Modifier.fillMaxSize()) {
                val maxPanel = maxHeight * 0.56f
                if (camera.portrait) Column(Modifier.fillMaxSize()) {
                    // Measure controls first, giving all remaining height to the viewfinder.
                    feed(Modifier.weight(1f).fillMaxWidth())
                    controls(Modifier.fillMaxWidth().heightIn(max = maxPanel))
                } else Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                    feed(Modifier.weight(1.3f).fillMaxHeight())
                    controls(Modifier.weight(1f))
                }
            }
        }
    }
}
