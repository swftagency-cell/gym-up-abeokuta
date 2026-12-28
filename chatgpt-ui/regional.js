'use strict'
// FAO/INFOODS Western Africa 2019, table 03. Per 100 g edible portion.
// Name, kcal, protein, available carbohydrates, fat, editable initial grams, aliases, source code.
// https://www.fao.org/fileadmin/user_upload/faoweb/2020/WAFCT_2019.xlsx
const regionalFoods={"wa28": ["Boiled fonio", 139.0, 2.9, 24.9, 1.6, 100, "acha,fonio", "01_003"],
 "wa45": ["Kenkey", 139.0, 3.7, 25.2, 2.1, 100, "fermented maize dough", "01_099"],
 "wa107": ["Boiled pearl millet", 152.0, 3.9, 26.8, 2.5, 100, "millet,gero", "01_033"],
 "wa197": ["Dry garri", 351.0, 1.2, 82.9, 0.5, 100, "garri,gari", "02_039"],
 "wa200": ["Boiled cassava", 121.0, 1.1, 27.0, 0.3, 100, "cassava", "02_003"],
 "wa207": ["Boiled cocoyam", 143.0, 3.4, 30.4, 0.3, 100, "cocoyam", "02_006"],
 "wa215": ["Unripe plantain fufu with palm oil", 185.0, 1.5, 25.2, 7.5, 100, "plantain fufu", "02_096"],
 "wa225": ["Boiled ripe plantain", 151.0, 1.4, 34.6, 0.2, 100, "boiled plantain", "02_057"],
 "wa231": ["Boiled unripe plantain", 151.0, 1.8, 30.3, 1.1, 100, "green plantain boiled", "02_064"],
 "wa249": ["Boiled orange sweet potato", 91.0, 1.0, 19.8, 0.2, 100, "sweet potato,boiled sweet potato", "02_072"],
 "wa259": ["Boiled taro", 125.0, 2.6, 24.9, 0.8, 100, "taro", "02_016"],
 "wa263": ["Boiled tiger nuts", 362.0, 4.6, 33.8, 21.2, 100, "boiled tiger nut", "02_025"],
 "wa266": ["Boiled water yam", 123.0, 2.5, 22.7, 0.1, 100, "water yam", "02_018"],
 "wa294": ["Boiled African yam beans", 121.0, 7.9, 17.8, 0.6, 100, "african yam bean", "03_011"],
 "wa300": ["Boiled bambara nuts", 161.0, 9.8, 16.8, 2.9, 100, "bambara beans,bambara groundnut", "03_012"],
 "wa317": ["Boiled white beans", 123.0, 8.2, 17.0, 0.9, 100, "white beans", "03_023"],
 "wa333": ["Boiled cowpeas", 122.0, 8.5, 18.3, 0.5, 100, "cowpea,cowpeas", "03_007"],
 "wa343": ["Boiled brown cowpeas", 122.0, 8.9, 17.6, 0.7, 100, "brown beans", "03_028"],
 "wa373": ["Boiled lentils", 124.0, 8.9, 17.5, 0.6, 100, "lentils", "03_031"],
 "wa383": ["Boiled pigeon peas", 135.0, 9.0, 18.1, 0.9, 100, "pigeon peas", "03_033"],
 "wa478": ["Boiled jute leaves", 50.0, 4.4, 3.2, 0.3, 100, "jute leaves", "04_039"],
 "wa496": ["Boiled okra", 31.0, 1.5, 3.8, 0.2, 100, "okra,okro", "04_042"],
 "wa595": ["Ripe mango", 70.0, 0.6, 15.3, 0.2, 100, "mango", "05_015"],
 "wa602": ["Ripe pawpaw", 59.0, 0.4, 13.0, 0.1, 100, "pawpaw,papaya", "05_017"],
 "wa612": ["Watermelon", 25.0, 0.5, 5.0, 0.1, 100, "water melon", "05_022"],
 "wa945": ["Groundnut oil", 900.0, 0.0, 0.0, 100.0, 10, "peanut oil", "11_003"],
 "wa953": ["Red palm oil", 898.0, 0.0, 0.0, 99.8, 10, "palm oil", "11_004"]}
Object.assign(foods,regionalFoods)
