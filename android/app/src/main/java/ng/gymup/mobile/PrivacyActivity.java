package ng.gymup.mobile;

import android.app.Activity;
import android.os.Bundle;
import android.app.AlertDialog;

public final class PrivacyActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        new AlertDialog.Builder(this).setTitle("Health Connect and Gym Up")
            .setMessage("You choose which activity, sleep, pulse and weight readings appear in Progress. The app reads up to 30 days while open. Daily values stay in memory and are excluded from uploads. You can opt into using sleep and exercise for readiness. Logged workouts remain separate. Disconnect in Health connections or revoke access in Health Connect.")
            .setPositiveButton("Done", null).setOnDismissListener(d -> finish()).show();
    }
}
