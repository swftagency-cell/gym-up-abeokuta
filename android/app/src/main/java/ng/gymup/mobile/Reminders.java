package ng.gymup.mobile;

import android.app.*;
import android.content.*;
import org.json.*;
import java.util.Calendar;

public final class Reminders extends BroadcastReceiver {
    private static final String CHANNEL="gymup.schedule";
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("schedule",0);}
    static void save(Context c,JSONObject schedule){
        prefs(c).edit().putString("times",schedule==null?null:schedule.toString()).apply();
        schedule(c);
    }
    private static PendingIntent alarm(Context c,int day){
        Intent i=new Intent(c,Reminders.class).putExtra("day",day);
        return PendingIntent.getBroadcast(c,day,i,PendingIntent.FLAG_IMMUTABLE);
    }
    private static void schedule(Context c){
        var alarms=c.getSystemService(AlarmManager.class);
        for(int day=0;day<=7;day++)alarms.cancel(alarm(c,day));
        try{
            JSONObject settings=new JSONObject(prefs(c).getString("times","{}"));
            if(!settings.optBoolean("nativeAlerts"))return;
            JSONArray days=settings.getJSONArray("days");
            for(int i=0;i<days.length();i++)set(c,days.getInt(i),settings.optString("training"));
            set(c,7,settings.optString("meal"));
        }catch(JSONException ignored){}
    }
    private static void set(Context c,int day,String time){
        if(day<0||day>7||!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))return;
        Calendar next=Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY,Integer.parseInt(time.substring(0,2)));
        next.set(Calendar.MINUTE,Integer.parseInt(time.substring(3)));
        next.set(Calendar.SECOND,0);next.set(Calendar.MILLISECOND,0);
        if(next.getTimeInMillis()<=System.currentTimeMillis())next.add(Calendar.DAY_OF_MONTH,1);
        if(day!=7)while(next.get(Calendar.DAY_OF_WEEK)!=day+1)next.add(Calendar.DAY_OF_MONTH,1);
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.getTimeInMillis(),alarm(c,day));
    }
    @Override public void onReceive(Context c,Intent i){
        int day=i.getIntExtra("day",-1);
        if(day>=0){
            var notifications=c.getSystemService(NotificationManager.class);
            notifications.createNotificationChannel(new NotificationChannel(CHANNEL,"Training and meals",NotificationManager.IMPORTANCE_DEFAULT));
            if(notifications.areNotificationsEnabled()&&prefs(c).contains("times")){
                boolean meal=day==7;
                Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.mark)
                    .setContentTitle("Gym Up").setContentText(meal?"Ready to log a meal?":"Review today’s training plan")
                    .setContentIntent(TrainingWidget.open(c,meal?"Nutrition":"Workouts")).setAutoCancel(true).build();
                notifications.notify(day,n);
            }
        }
        schedule(c);
    }
}
