<?php

namespace Database\Seeders;

use App\Models\Gym;
use App\Models\HubItem;
use Illuminate\Database\Seeder;

// Only run explicitly on a local demo database after DatabaseSeeder.
class DiscoveryPreviewSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local') || !config('gymup.show_demo_roster')) {
            throw new \RuntimeException('Local preview only.');
        }
        $sample = Gym::where('slug', 'olumo-strength-house-kuto')->firstOrFail();
        foreach ([
            ['lagos-palm', 'Palm Studio', 'Lekki, Lagos', 'Classes', 25000],
            ['lagos-yard', 'Yard Strength', 'Yaba, Lagos', 'Strength', 18000],
            ['fct-grove', 'Grove Fitness', 'Wuse, Abuja, FCT', 'Cardio', null],
            ['oyo-rise', 'Rise Studio', 'Bodija, Ibadan, Oyo', 'Classes', 15000],
        ] as [$slug, $name, $area, $type, $price]) {
            $gym = Gym::firstOrNew(['slug' => $slug]);
            $gym->fill($sample->only(['amenities','opening_hours','cancellation_terms']));
            $gym->fill(['name'=>$name,'locality'=>$area,'area'=>$area,'address'=>$area,
                'manager_name'=>'Preview team','manager_contact'=>'','is_verified'=>true,
                'description'=>$type.' · Sample gym','equipment'=>[$type==='Cardio'?'Treadmill':'Dumbbells','Mats']])->save();
            if ($price) {
                $gym->plans()->updateOrCreate(['name'=>'Monthly'], ['duration_days'=>30,'price_kobo'=>$price*100]);
            }
        }
        foreach (['loops'=>'Ibara, Abeokuta, Ogun','iron'=>'Oke-Ilewo, Abeokuta, Ogun','bag'=>'Lekki, Lagos','top'=>'Wuse, Abuja, FCT'] as $id=>$area) {
            HubItem::whereKey($id)->update(['pickup_area'=>$area, 'terms'=>'Sample pickup in '.$area]);
        }
        HubItem::whereKey('bottle')->update(['ships_nationwide'=>true,'terms'=>'Delivery across Nigeria']);
    }
}
