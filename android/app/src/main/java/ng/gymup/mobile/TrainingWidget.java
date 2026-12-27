package ng.gymup.mobile;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.widget.RemoteViews;

public final class TrainingWidget extends AppWidgetProvider {
    static PendingIntent open(Context c,String route){
        Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse("gymup://open/"+route),c,MainActivity.class);
        return PendingIntent.getActivity(c,0,i,PendingIntent.FLAG_IMMUTABLE);
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids){
        RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.training);
        view.setOnClickPendingIntent(R.id.area0,open(c,"Workouts"));
        view.setOnClickPendingIntent(R.id.area1,open(c,"Nutrition"));
        view.setOnClickPendingIntent(R.id.area2,open(c,"Dashboard"));
        manager.updateAppWidget(ids,view);
    }
}
