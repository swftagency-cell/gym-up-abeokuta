package ng.gymup.mobile;

import android.health.connect.*;
import android.health.connect.datatypes.*;
import android.os.OutcomeReceiver;
import org.json.JSONObject;
import java.time.*;
import java.util.*;
import java.util.concurrent.Executor;
import java.util.function.*;
import static android.health.connect.HealthPermissions.*;

// One short-lived query group per foreground refresh. No raw samples cross the web bridge.
final class DailyReadings {
    static final Map<String,String> permissions=Map.of(
        "steps",READ_STEPS,"active",READ_ACTIVE_CALORIES_BURNED,"distance",READ_DISTANCE,
        "exercise",READ_EXERCISE,"sessions",READ_EXERCISE,"heart",READ_HEART_RATE,
        "weight",READ_WEIGHT,"sleep",READ_SLEEP);
    private final HealthConnectManager manager;
    private final Executor executor;
    private final Consumer<JSONObject> done;
    private final LocalDate today=LocalDate.now();
    private final Map<String,Map<String,Number>> rows=new HashMap<>();
    private final Set<String> sessions=new HashSet<>();
    private int pending;
    private int failures;
    DailyReadings(HealthConnectManager manager, Executor executor, Consumer<JSONObject> done){
        this.manager=manager; this.executor=executor; this.done=done;
    }
    void read(Set<String> fields){
        pending=fields.size();
        for(String field:fields){
            try {
                switch(field){
                    case "steps" -> daily(field,StepsRecord.STEPS_COUNT_TOTAL,n->n);
                    case "heart" -> daily(field,HeartRateRecord.BPM_AVG,n->n);
                    case "exercise" -> daily(field,ExerciseSessionRecord.EXERCISE_DURATION_TOTAL,n->n/60000.0);
                    case "sleep" -> daily(field,SleepSessionRecord.SLEEP_DURATION_TOTAL,n->n/60000.0);
                    case "distance" -> daily(field,DistanceRecord.DISTANCE_TOTAL,d->d.getInMeters()/1000);
                    case "active" -> daily(field,ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL,e->e.getInCalories()/1000);
                    case "weight" -> daily(field,WeightRecord.WEIGHT_AVG,w->w.getInGrams()/1000);
                    case "sessions" -> workouts(-1);
                    default -> finish(false);
                }
            } catch(RuntimeException e){finish(false);}
        }
    }
    private Map<String,Number> row(LocalDate day){
        return rows.computeIfAbsent(day.toString(),d->new HashMap<>());
    }
    private void finish(boolean ok){
        if(!ok)failures++;
        if(--pending==0)done.accept(rows.isEmpty()&&failures>0?null:new JSONObject(rows));
    }
    private <T> void daily(String key, AggregationType<T> metric, ToDoubleFunction<T> convert){
        // A noon boundary puts both halves of overnight sleep on the morning date.
        int shift=key.equals("sleep")?12:0;
        LocalDateTime end=today.plusDays(1).atStartOfDay().minusHours(shift);
        LocalTimeRangeFilter range=new LocalTimeRangeFilter.Builder()
            .setStartTime(end.minusDays(30)).setEndTime(end).build();
        AggregateRecordsRequest<T> request=new AggregateRecordsRequest.Builder<T>(range)
            .addAggregationType(metric).build();
        manager.aggregateGroupByPeriod(request,Period.ofDays(1),executor,new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<T>>,HealthConnectException>(){
            public void onError(HealthConnectException e){finish(false);}
            public void onResult(List<AggregateRecordsGroupedByPeriodResponse<T>> groups){
                for(var group:groups){
                    T raw=group.get(metric);
                    if(raw==null)continue;
                    double value=convert.applyAsDouble(raw);
                    if(!Double.isFinite(value)||value<0)continue;
                    int factor=key.equals("distance")||key.equals("weight")?100:1;
                    row(group.getStartTime().plusHours(shift).toLocalDate()).put(key,Math.round(value*factor)/(double)factor);
                }
                finish(true);
            }
        });
    }
    private void workouts(long token){
        var range=new LocalTimeRangeFilter.Builder().setStartTime(today.minusDays(29).atStartOfDay())
            .setEndTime(today.plusDays(1).atStartOfDay()).build();
        var query=new ReadRecordsRequestUsingFilters.Builder<>(ExerciseSessionRecord.class)
            .setTimeRangeFilter(range).setPageSize(500);
        if(token!=-1)query.setPageToken(token);
        manager.readRecords(query.build(),executor,new OutcomeReceiver<ReadRecordsResponse<ExerciseSessionRecord>,HealthConnectException>(){
            public void onError(HealthConnectException e){finish(false);}
            public void onResult(ReadRecordsResponse<ExerciseSessionRecord> result){
                for(ExerciseSessionRecord record:result.getRecords()){
                    if(!sessions.add(record.getStartTime()+"/"+record.getEndTime()))continue;
                    var day=record.getStartTime().atOffset(record.getStartZoneOffset()).toLocalDate();
                    row(day).merge("sessions",1,(a,b)->a.intValue()+1);
                }
                if(result.getNextPageToken()==-1)finish(true);
                else try{workouts(result.getNextPageToken());}catch(RuntimeException e){finish(false);}
            }
        });
    }
}
