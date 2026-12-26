# BaYou training notes

Updated Dec 25, 2026. 400 training photos for Lx and two exams of 20.

The working copy of the photos is in Arnaud's Google Drive, and Colab trains from there.

## Departments

BaYou is Tread's own detection model. Names, scores and versions: `data/bayou.json`. Full guide: `ReadMe/BaYou.md`.

| Department | Its one job | Training labels |
|---|---|---|
| BaYou-Lx | Lane lines, crosswalks and everything painted on the ground | 400 of 400 |
| BaYou-Rx | Any surface a person would drive on, and where it ends | 0 of 200 |
| BaYou-Cx | Every vehicle | 200 of 200 |
| BaYou-Px | People | 200 of 200 |
| BaYou-LLx | Traffic lights and walk signals | 200 of 200 |
| BaYou-Sx | Signs. Boxed as "sign", not sorted by type yet | 200 of 200 |

Lx says "I see paint." Rx says "you can drive here, and it ends there." Keep them separate on the screen too: one is seen, the other is judged.

## Labels on each photo

Every photo keeps its picture untouched and has one text file per layer, with the same name.

| Layer | Folder | Done |
|---|---|---|
| Paint | `labels/train` | 200 of 200 |
| Objects | `objects/labels/train` | 200 of 200 |
| Road | `road/labels/train` | 0 of 200 (exam photos: 20 of 20 drafted) |

All labels are drafts until a person reviews them.

## BaYou-Rx label rules (draft)

| Number | Name | What it covers |
|---|---|---|
| 0 | road | The surface you can drive on: concrete, asphalt, gravel or dirt |
| 1 | edge_curb | Where the road ends at a curb |
| 2 | edge_soft | Where the road ends at grass, dirt or a ditch |
| 3 | edge_barrier | Where the road ends at a wall, rail or barrels |
| 4 | lane_split | Where lanes divide without clear paint: reflector dots, seams, worn dashes |
| 5 | unsure | Skipped in training |

- Never mix these into the paint labels. A curb or a seam is not paint.
- Sidewalks, grass, ditches and raised medians are not road.
- Cars sitting on the road do not end the road.
- lane_split is a judgment, so it always stays separate from real paint.

## What is done

1. 200 training photos labeled for paint and objects.
2. 20 exam photos labeled for paint, objects and road.
3. BaYou Lx v1 trained on 90 photos: 75.5 out of 100 on the exam.
4. BaYou Lx v2 trained on all 200: 84.3 out of 100.
5. 200 more photos for Lx only, from comma10k (MIT license): c1_001 to c1_100, mostly hard ones, and c2_001 to c2_100, about half everyday roads. Labeled across the whole view. The corridor code picks our lane from the home base.
6. A second exam: ct_01 to ct_20, picked at random, from cars that appear in no training photo. Never train on them.
7. BaYou Lx v3 trained on all 400: 85.5 on the first exam, 88.8 on the second (v2: 84.3 and 84.3).

For Lx v2, crosswalks that had been outlined line by line were joined into whole crosswalks, in 9 photos: slc_04, b15_1978, b16_1991, b16_1992, b16_1995, b18_2007, b19_2021, b19_2022, b20_2038. The original zips still have the old outlines.

## What comes next

1. Road labels on the 10 photos of zip 20, guided by Arnaud's red lines. He checks them.
2. The other 190 photos, same rules, as one small add-on zip. The 20 original zips stay as they are.
3. For Lx V4: faded yellow lines on cracked road, night, crosswalks, and curbs that look like lines.

Arnaud's red lines on zip 20: lane splits on 2067, 2068, 2073, 2074, 2075. Road edges on 2065, 2066, 2076 and the right side of 2075.

## All 200 photos

These are screenshots, for experiments only. Photos from Arnaud's own drives will replace them in the owned line. See `ReadMe/BaYou.md`.

Stored in Cloudflare R2: `tread-data` > `datasets`. Every name ends in `.png`.

| Zip | File | Where | Photos |
|---|---|---|---|
| 1 | tread_combined_10.zip | mixed first batch | b2_1794, b2_1795, b2_1796, b2_1797, b2_1798, slc_01, slc_02, slc_03, slc_04, slc_05 |
| 2 | tread_zip02_b3_10.zip | mixed roads | b3_1833, b3_1834, b3_1835, b3_1836, b3_1837, b3_1838, b3_1840, b3_1841, b3_1842, b3_1843 |
| 3 | tread_zip03_b4_10.zip | night and dusk | b4_1851, b4_1852, b4_1853, b4_1854, b4_1855, b4_1856, b4_1857, b4_1858, b4_1859, b4_1860 |
| 4 | tread_zip04_b5_10.zip | Miami and Florida Keys | b5_1861, b5_1862, b5_1863, b5_1864, b5_1865, b5_1866, b5_1867, b5_1868, b5_1869, b5_1871 |
| 5 | tread_zip05_b6_10.zip | California | b6_1872, b6_1873, b6_1875, b6_1876, b6_1877, b6_1878, b6_1879, b6_1880, b6_1881, b6_1882 |
| 6 | tread_zip06_b7_10.zip | Houston downtown and neighborhood | b7_1883, b7_1884, b7_1885, b7_1886, b7_1887, b7_1888, b7_1889, b7_1890, b7_1891, b7_1894 |
| 7 | tread_zip07_b8_10.zip | Houston to Austin, overcast to dusk | b8_1896, b8_1897, b8_1898, b8_1899, b8_1900, b8_1901, b8_1902, b8_1903, b8_1904, b8_1906 |
| 8 | tread_zip08_b9_10.zip | Houston, bright sun | b9_1907, b9_1908, b9_1909, b9_1910, b9_1911, b9_1912, b9_1913, b9_1914, b9_1915, b9_1916 |
| 9 | tread_zip09_b10_10.zip | Houston neighborhoods, deep shade | b10_1917, b10_1918, b10_1919, b10_1920, b10_1921, b10_1922, b10_1923, b10_1924, b10_1926, b10_1927 |
| 10 | tread_zip10_b11_10.zip | Texas highways | b11_1928, b11_1929, b11_1930, b11_1931, b11_1932, b11_1934, b11_1935, b11_1936, b11_1937, b11_1938 |
| 11 | tread_zip11_b12_10.zip | downtown Houston at night | b12_1939, b12_1940, b12_1941, b12_1942, b12_1943, b12_1944, b12_1945, b12_1946, b12_1947, b12_1949 |
| 12 | tread_zip12_b13_10.zip | Houston area freeways | b13_1950, b13_1951, b13_1952, b13_1953, b13_1954, b13_1955, b13_1956, b13_1957, b13_1958, b13_1959 |
| 13 | tread_zip13_b14_10.zip | Houston neighborhoods | b14_1964, b14_1965, b14_1966, b14_1967, b14_1968, b14_1970, b14_1971, b14_1972, b14_1973, b14_1974 |
| 14 | tread_zip14_b15_10.zip | Houston east side to downtown | b15_1975, b15_1976, b15_1977, b15_1978, b15_1979, b15_1980, b15_1981, b15_1982, b15_1983, b15_1984 |
| 15 | tread_zip15_b16_10.zip | Kirby, Medical Center, West U | b16_1985, b16_1986, b16_1987, b16_1988, b16_1989, b16_1990, b16_1991, b16_1992, b16_1994, b16_1995 |
| 16 | tread_zip16_b17_10.zip | north of Houston | b17_1996, b17_1997, b17_1998, b17_1999, b17_2000, b17_2001, b17_2002, b17_2003, b17_2004, b17_2005 |
| 17 | tread_zip17_b18_10.zip | sunset to night | b18_2006, b18_2007, b18_2008, b18_2009, b18_2010, b18_2011, b18_2012, b18_2013, b18_2014, b18_2015 |
| 18 | tread_zip18_b19_10.zip | Katy and Sugar Land | b19_2018, b19_2019, b19_2021, b19_2022, b19_2023, b19_2024, b19_2025, b19_2026, b19_2027, b19_2029 |
| 19 | tread_zip19_b20_10.zip | downtown to Kirby, low sun | b20_2030, b20_2031, b20_2032, b20_2033, b20_2034, b20_2035, b20_2036, b20_2037, b20_2038, b20_2039 |
| 20 | tread_zip20_b21_10.zip | Tidwell area, worn paint, dirt shoulders | b21_2064, b21_2065, b21_2066, b21_2067, b21_2068, b21_2072, b21_2073, b21_2074, b21_2075, b21_2076 |

## The exam

20 photos, never trained on. Every new version takes the same exam, so scores can be compared. The answer key is a draft until a person reviews it.

| Batch | File | Photos |
|---|---|---|
| t1 | tread_test01_t1_10.zip | 2092, 2093, 2094, 2096, 2097, 2098, 2099, 2100, 2101, 2102 |
| t2 | tread_test02_t2_10.zip | 2078, 2079, 2080, 2083, 2085, 2086, 2088, 2089, 2090, 2091 |

2099, 2100, 2101 and 2102 look like the same drive as training zip 20, so scores are also given without them ("new drives only").
