package ng.gymup.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.*;
import android.health.connect.HealthConnectManager;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.*;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://gym-up-abeokuta.onrender.com";
    private WebView app;
    private FrameLayout frame;
    private Button unlock;
    private WebMessagePort port;
    private String owner="";
    private Set<String> fields=Set.of();
    private int generation;
    private PermissionRequest camera;
    private JSONObject schedule;
    private final java.util.concurrent.ExecutorService decoder=java.util.concurrent.Executors.newSingleThreadExecutor();
    private ValueCallback<Uri[]> picker;
    private boolean locked,requesting,authenticating,loaded;
    private String route;
    private static final int HEALTH=4,CAMERA=5,PICK=6;

    private String route(Intent input){
        Uri u=input.getData();
        if(u==null||!"gymup".equals(u.getScheme())||!"open".equals(u.getHost()))return "Today";
        String s=u.getPath();
        if(s!=null&&s.matches("/(Today|Nutrition|Workouts|Dashboard|Settings|Community|Workouts/(workout|programme)/[A-Za-z0-9_-]+|Community/(profile|challenge)/[A-Za-z0-9_-]+)"))return s.substring(1);
        return "Today";
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);route=route(intent);
        if(!locked)open();
    }
    private void open(){
        if(locked)return;
        if(!loaded||route!=null){
            app.loadUrl(ORIGIN+"/#"+(route==null?"Today":route));
            loaded=true;route=null;
        }
        app.setVisibility(View.VISIBLE);
        unlock.setVisibility(View.GONE);
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        route=route(getIntent());
        frame=new FrameLayout(this);app=new WebView(this);
        frame.setOnApplyWindowInsetsListener((v,insets)->{
            var safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            return WindowInsets.CONSUMED;
        });
        frame.addView(app);unlock=new Button(this);unlock.setText("Unlock Gym Up");
        unlock.setOnClickListener(v->authenticate(false));
        frame.addView(unlock,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        setContentView(frame);
        var settings=app.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(app,false);
        app.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                if(!r.isForMainFrame())return true;
                if(trusted(r.getUrl()))return false;
                if(r.hasGesture()&&"https".equals(r.getUrl().getScheme())){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(RuntimeException ignored){}
                }
                return true;
            }
            public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){clearPort();}
            public void onPageFinished(WebView v,String url){
                if(!trusted(Uri.parse(url))||!trustedPage()||port!=null)return;
                WebMessagePort[] pair=app.createWebMessageChannel();
                port=pair[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    public void onMessage(WebMessagePort source,WebMessage message){
                        if(port==source&&trustedPage()&&!locked)command(message.getData());
                    }
                });
                app.postWebMessage(new WebMessage("gymup-health-v1",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
            }
            public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame()&&!isFinishing())new AlertDialog.Builder(MainActivity.this)
                    .setMessage("Gym Up could not open. Check your connection.").setPositiveButton("Retry",(d,i)->app.reload()).show();
            }
        });
        app.setWebChromeClient(new WebChromeClient(){
            public void onPermissionRequest(PermissionRequest request){
                if(locked||!trustedPage()||!ORIGIN.equals(request.getOrigin().toString().replaceFirst("/$",""))||
                   !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)||camera!=null){
                    request.deny();return;
                }
                camera=request;
                if(allowed(Manifest.permission.CAMERA))finishCamera();
                else requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA);
            }
            public void onPermissionRequestCanceled(PermissionRequest request){if(camera==request)camera=null;}
            public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(locked||!trustedPage()||picker!=null)return false;
                picker=cb;
                try{startActivityForResult(new Intent("android.provider.action.PICK_IMAGES").setType("image/*"),PICK);}
                catch(RuntimeException e){picker=null;return false;}
                return true;
            }
        });
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,()->{
            if(locked)finish();
            else app.evaluateJavascript("(()=>{if(document.querySelector('dialog[open]')){closeModal();return true}return false})()",value->{
                if(!"true".equals(value)){if(app.canGoBack())app.goBack();else finish();}
            });
        });
        locked=getPreferences(0).getBoolean("lock",false);
        if(locked)app.setVisibility(View.INVISIBLE);else open();
    }
    private boolean trusted(Uri u){return "https".equals(u.getScheme())&&"gym-up-abeokuta.onrender.com".equals(u.getHost())
            &&(u.getPort()==-1||u.getPort()==443)&&"/".equals(u.getPath());}
    private boolean trustedPage(){return app.getUrl()!=null&&trusted(Uri.parse(app.getUrl()));}
    private boolean allowed(String p){return checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}
    private void finishCamera(){
        if(camera==null)return;
        if(allowed(Manifest.permission.CAMERA)&&trustedPage()&&!locked)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else camera.deny();
        camera=null;
    }
    @Override protected void onActivityResult(int code,int status,Intent result){
        super.onActivityResult(code,status,result);
        if(code==PICK&&picker!=null){
            Uri item=status==RESULT_OK&&result!=null?result.getData():null;
            picker.onReceiveValue(item!=null&&"content".equals(item.getScheme())&&trustedPage()?new Uri[]{item}:null);picker=null;
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] p,int[] result){
        super.onRequestPermissionsResult(code,p,result);
        if(code==7){
            if(allowed(Manifest.permission.POST_NOTIFICATIONS))Reminders.save(this,schedule);
            else Toast.makeText(this,"Phone notifications disabled. Bell reminders are saved.",Toast.LENGTH_LONG).show();
            schedule=null;
        }
        if(code==HEALTH){requesting=false;refresh();}
        if(code==CAMERA)finishCamera();
    }
    private void command(String data){
        try{
            JSONObject msg=new JSONObject(data);
            String action=msg.getString("command");
            if(action.equals("reminders")){
                schedule=msg.optJSONObject("schedule");
                if(schedule!=null&&schedule.optBoolean("nativeAlerts")&&!allowed(Manifest.permission.POST_NOTIFICATIONS))
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},7);
                else {Reminders.save(this,schedule);schedule=null;}
                return;
            }
            if(action.equals("barcode")){
                String dataJpeg=msg.getString("jpeg");
                int scan=msg.getInt("scan");
                var source=port;
                decoder.execute(()->{
                    String value=Barcode.read(dataJpeg);
                    runOnUiThread(()->{
                        if(!locked&&source==port&&trustedPage()){
                            try{port.postMessage(new WebMessage(new JSONObject().put("scan",scan).put("barcode",value).toString()));}
                            catch(JSONException|IllegalStateException ignored){}
                        }
                    });
                });
                return;
            }
            if(action.equals("lock")){authenticate(true);return;}
            if(!Set.of("ready","connect","disconnect").contains(action))return;
            owner=msg.getString("scope");
            generation++;
            var list=msg.getJSONArray("fields");
            Set<String> selected=new HashSet<>();
            for(int i=0;i<list.length();i++){
                String k=list.getString(i);
                if(DailyReadings.permissions.containsKey(k))selected.add(k);
            }
            var prefs=getPreferences(0);
            if(action.equals("disconnect")){
                fields=Set.of();prefs.edit().remove("owner").remove("fields").apply();return;
            }
            if(action.equals("connect")){
                prefs.edit().putString("owner",owner).putStringSet("fields",selected).apply();
            }else{
                if(!owner.equals(prefs.getString("owner",null)))selected.clear();
                selected.retainAll(prefs.getStringSet("fields",Set.of()));
            }
            fields=selected;
            if(action.equals("connect")&&!requesting){
                var ask=fields.stream().map(DailyReadings.permissions::get).distinct().filter(p->!allowed(p)).toArray(String[]::new);
                if(ask.length>0){requesting=true;requestPermissions(ask,HEALTH);return;}
            }
            refresh();
        }catch(JSONException|RuntimeException e){requesting=false;send("error",null);}
    }
    private void refresh(){
        if(port==null||requesting||locked||fields.isEmpty()||!trustedPage())return;
        int query=++generation;
        var service=getSystemService(HealthConnectManager.class);
        if(service==null){send("error",null);return;}
        Set<String> granted=new HashSet<>(fields);
        granted.removeIf(k->!allowed(DailyReadings.permissions.get(k)));
        if(granted.isEmpty()){send("none",null);return;}
        new DailyReadings(service,getMainExecutor(),rows->{
            if(query==generation)send(rows==null?"error":rows.length()==0?"none":"ready",rows);
        }).read(granted);
    }
    private void send(String status,JSONObject rows){
        if(port==null||locked||!trustedPage())return;
        try{port.postMessage(new WebMessage(new JSONObject().put("scope",owner).put("days",rows).put("status",status).toString()));}
        catch(JSONException|IllegalStateException ignored){}
    }
    private void clearPort(){
        ++generation;fields=Set.of();owner="";
        if(port!=null){port.close();port=null;}
        if(camera!=null){camera.deny();camera=null;}
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
    }
    private void authenticate(boolean toggle){
        if(authenticating)return;
        int kinds=BiometricManager.Authenticators.BIOMETRIC_STRONG|BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        if(getSystemService(BiometricManager.class).canAuthenticate(kinds)!=BiometricManager.BIOMETRIC_SUCCESS){
            Toast.makeText(this,"Set up a secure screen lock first",Toast.LENGTH_LONG).show();return;
        }
        boolean next=!getPreferences(0).getBoolean("lock",false);
        authenticating=true;
        new BiometricPrompt.Builder(this).setTitle(toggle?(next?"Enable Gym Up lock":"Disable Gym Up lock"):"Unlock Gym Up")
            .setAllowedAuthenticators(kinds).build().authenticate(new CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
                public void onAuthenticationError(int code,CharSequence reason){authenticating=false;}
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r){
                    authenticating=false;
                    if(toggle){
                        getPreferences(0).edit().putBoolean("lock",next).apply();
                        Toast.makeText(MainActivity.this,next?"App lock enabled":"App lock disabled",Toast.LENGTH_SHORT).show();
                    }
                    locked=false;open();refresh();
                }
            });
    }
    @Override protected void onStop(){
        super.onStop();
        if(getPreferences(0).getBoolean("lock",false)){
            locked=true;generation++;app.setVisibility(View.INVISIBLE);unlock.setVisibility(View.VISIBLE);
        }
    }
    @Override protected void onResume(){super.onResume();if(locked)authenticate(false);else refresh();}
    @Override protected void onDestroy(){decoder.shutdownNow();clearPort();app.destroy();super.onDestroy();}
}
