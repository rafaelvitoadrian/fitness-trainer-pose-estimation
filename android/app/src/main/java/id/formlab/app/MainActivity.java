package id.formlab.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import java.util.regex.*;

public class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private WebView web;
    private PermissionRequest permission;
    private ValueCallback<Uri[]> chooser;
    private byte[] download;

    private String mime(String path) {
        if(path.endsWith(".wasm")) return "application/wasm";
        if(path.endsWith(".js")) return "text/javascript";
        if(path.endsWith(".woff2")) return "font/woff2";
        if(path.endsWith(".svg")) return "image/svg+xml";
        if(path.endsWith(".csv")) return "text/csv";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(path));
        return type == null ? "application/octet-stream" : type;
    }
    private WebResourceResponse local(WebResourceRequest request) {
        Uri url = request.getUrl();
        String path=url.getPath();
        try {
            if(!url.toString().startsWith(ORIGIN+"/") || path==null || path.contains("..")) throw new IOException();
            String file = path.equals("/") ? "index.html" : path.substring(1);
            InputStream in=getAssets().open(file);
            int size=in.available(), code=200;
            Map<String,String> headers = new HashMap<>();
            headers.put("Accept-Ranges","bytes");
            headers.put("Content-Length",Integer.toString(size));
            String range=request.getRequestHeaders().get("Range");
            if(range!=null){
                Matcher m=Pattern.compile("bytes=(\\d+)-(\\d*)").matcher(range);
                if(m.matches()){
                    int first=Integer.parseInt(m.group(1));
                    int end=m.group(2).isEmpty()?size-1:Math.min(size-1,Integer.parseInt(m.group(2)));
                    if(first<0||first>end)throw new IOException();
                    DataInputStream data=new DataInputStream(in);
                    if(data.skipBytes(first)!=first)throw new IOException();
                    byte[] bytes=new byte[end-first+1]; data.readFully(bytes); data.close();
                    in=new ByteArrayInputStream(bytes);
                    headers.put("Content-Range","bytes "+first+"-"+end+"/"+size);
                    headers.put("Content-Length",""+bytes.length);
                    code=206;
                }
            }
            return new WebResourceResponse(mime(file),null,code,code==200?"OK":"Partial Content",headers,in);
        } catch(Exception e){
            return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
        }
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        setContentView(web);
        web.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Reports(),"Formlab");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri url=req.getUrl();
                if(!req.isForMainFrame() && "https".equals(url.getScheme()) && url.getPath()!=null
                    && url.getPath().matches("/api/sessions(/[0-9-]+)?") && !url.toString().startsWith(ORIGIN+"/")) return null;
                return local(req);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=callback;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("video/*").addCategory(Intent.CATEGORY_OPENABLE),11);
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!r.getOrigin().toString().replaceFirst("/$","").equals(ORIGIN)||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){r.deny();return;}
                permission=r;
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)finishPermission();
                else requestPermissions(new String[]{Manifest.permission.CAMERA},12);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(permission==r)permission=null;}
        });
        web.loadUrl(ORIGIN+"/");
    }
    private void finishPermission(){
        if(permission==null)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)
            permission.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else permission.deny();
        permission=null;
    }
    @Override public void onRequestPermissionsResult(int id,String[] p,int[] result){if(id==12)finishPermission();}
    public class Reports {
        @JavascriptInterface public void printReport(){
            runOnUiThread(()->((PrintManager)getSystemService(PRINT_SERVICE)).print("Formlab",web.createPrintDocumentAdapter("Formlab"),null));
        }
        @JavascriptInterface public void save(String name,String value){
            if(!name.matches("formlab\\.(csv|webm|gif)"))return;
            final byte[] bytes=Base64.decode(value,Base64.DEFAULT);
            runOnUiThread(()->{
                download=bytes;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime(name)).putExtra(Intent.EXTRA_TITLE,name).addCategory(Intent.CATEGORY_OPENABLE),13);
            });
        }
    }
    @Override protected void onActivityResult(int id,int result,Intent data){
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(id==11&&chooser!=null){chooser.onReceiveValue(uri==null?null:new Uri[]{uri});chooser=null;}
        if(id==13){
            byte[] bytes=download;download=null;
            if(uri!=null&&bytes!=null)new Thread(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri)){out.write(bytes);}
                catch(Exception e){runOnUiThread(()->Toast.makeText(this,"Gagal menyimpan",Toast.LENGTH_LONG).show());}
            }).start();
        }
    }
    @Override protected void onPause(){web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();}
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
