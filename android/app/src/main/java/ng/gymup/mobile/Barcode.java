package ng.gymup.mobile;

import android.graphics.*;
import android.util.Base64;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;

final class Barcode {
    static String read(String data){
        if(data.length()>1800000)return "";
        try{
            byte[] raw=Base64.decode(data,Base64.DEFAULT);
            BitmapFactory.Options options=new BitmapFactory.Options();
            options.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(raw,0,raw.length,options);
            if(options.outWidth>1400||options.outHeight>1400||options.outWidth<=0||options.outHeight<=0)return "";
            options.inJustDecodeBounds=false;
            Bitmap image=BitmapFactory.decodeByteArray(raw,0,raw.length,options);
            int w=image.getWidth(),h=image.getHeight();
            int[] pixels=new int[w*h];
            image.getPixels(pixels,0,w,0,0,w,h);image.recycle();
            BinaryBitmap bitmap=new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(w,h,pixels)));
            String value=new MultiFormatReader().decode(bitmap).getText();
            return value.matches("[0-9]{8,14}")?value:"";
        }catch(Exception e){return "";}
    }
}
