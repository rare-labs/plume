# Discovery candidates 2026-11

Chrome UX Report, country CA, dataset 202611. File: https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main/data/country/ca/202611.csv.gz.
Expansion order is Québec, then Canada, then the world. This file has the first two lists. An origin is Québec only for a documented signal: `.qc.ca` or `.quebec`, a Québec place label in the hostname, homepage `html lang` of `fr` or `fr-CA`, or a QC address or an H, G, or J postal code in the homepage or JSON-LD. Canada is every other `.ca` origin. Origins already in `data/sites.json` are left out.
Anchor assumption, once: the public model treats rank 1000 as 5,000,000 visits a month. Discovery uses the centre of that bracket, so a top-1000 origin is 10,000,000 visits a month, and a coarser bracket uses the same anchor at its own centre. The modelled score is that visit estimate times the median of 3 homepage loads. Yearly CO₂ in the tables is shown to 2 significant figures. The JSON keeps the full value.
Each load is PlumeBot, stopped at the load event, with robots.txt respected and no scroll. A page whose passes disagree by more than 20% is unstable and stays out of the top 50. Hosting is not known, so CO₂ uses the global grid for the data centre.
The organization is the current federal name only when the homepage states a `legalName` or a corporation number that matches exactly one active Corporations Canada record. Anything else is unknown.

Eligible 139492, loads 2683, scored 1839, robots skips 282, unusable 467, unstable 64, resolved 1.

## Québec

| # | Origin | Rank | Bytes | Impact | t CO₂/year | Reason | Organization |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | https://moodle.sainteanne.ca | 5000 | 59964566 | 99940963321522 | 130 | lang:fr | unknown |
| 2 | https://mediat.ca | 5000 | 38650112 | 64416866216704 | 87 | lang:fr postal:J9T 2M3 address:QC | unknown |
| 3 | https://www.centris.ca | 1000 | 6108325 | 61083250000000 | 82 | lang:fr | unknown |
| 4 | https://www.noovomoi.ca | 1000 | 5857692 | 58576920000000 | 79 | lang:fr-CA | unknown |
| 5 | https://www.rds.ca | 1000 | 5692146 | 56921460000000 | 76 | lang:fr-CA | unknown |
| 6 | https://www.salutbonjour.ca | 1000 | 5442663 | 54426630000000 | 73 | lang:fr | unknown |
| 7 | https://www.leons.ca | 1000 | 5180695 | 51806950000000 | 70 | postal:J2A 1B4 | unknown |
| 8 | https://www.sail.ca | 1000 | 4708197 | 47081970000000 | 63 | postal:H7P 4J7 address:QC | unknown |
| 9 | https://www.alloprof.qc.ca | 1000 | 4261777 | 42617770000000 | 57 | tld:qc.ca lang:fr | unknown |
| 10 | https://www.metro.ca | 1000 | 4049835 | 40498350000000 | 54 | lang:fr-CA | unknown |
| 11 | https://www.7jours.ca | 1000 | 3692652 | 36926520000000 | 50 | lang:fr | unknown |
| 12 | https://www.bnc.ca | 1000 | 3077027 | 30770270000000 | 41 | lang:fr | unknown |
| 13 | https://www.autotrader.ca | 1000 | 2917818 | 29178180000000 | 39 | postal:J6E 0M2 | unknown |
| 14 | https://www.bathandbodyworks.ca | 1000 | 2779250 | 27792500000000 | 37 | postal:H4R 3B2 | unknown |
| 15 | https://ena.etsmtl.ca | 1000 | 2644938 | 26449380000000 | 36 | lang:fr | unknown |
| 16 | https://www.journalexpress.ca | 5000 | 13656442 | 22760741218814 | 31 | lang:fr-CA | unknown |
| 17 | https://meteo.gc.ca | 1000 | 2220690 | 22206900000000 | 30 | lang:fr | unknown |
| 18 | https://ena01.uqam.ca | 1000 | 2046419 | 20464190000000 | 27 | lang:fr | unknown |
| 19 | https://saaqclic.saaq.gouv.qc.ca | 1000 | 2007255 | 20072550000000 | 27 | tld:qc.ca lang:fr | unknown |
| 20 | https://saaq.gouv.qc.ca | 1000 | 1969161 | 19691610000000 | 26 | tld:qc.ca lang:fr | unknown |
| 21 | https://moodle.cssps.gouv.qc.ca | 5000 | 11545180 | 19241970515060 | 26 | tld:qc.ca | unknown |
| 22 | https://www.recettes.qc.ca | 5000 | 11340063 | 18900108780021 | 25 | tld:qc.ca | unknown |
| 23 | https://moodle.collegeahuntsic.qc.ca | 5000 | 10765264 | 17942110255088 | 24 | tld:qc.ca lang:fr | unknown |
| 24 | https://referencesfrancisation.immigration-quebec.gouv.qc.ca | 5000 | 10428451 | 17380755142817 | 23 | tld:qc.ca place:quebec lang:fr | unknown |
| 25 | https://monportail.uqam.ca | 5000 | 10188545 | 16980911729515 | 23 | lang:fr | unknown |
| 26 | https://www.viarail.ca | 5000 | 9309263 | 15515441436421 | 21 | postal:G1K 3X2 | unknown |
| 27 | https://www.brunet.ca | 5000 | 9293721 | 15489538097907 | 21 | lang:fr | unknown |
| 28 | https://cvm.omnivox.ca | 10000 | 22021133 | 14680762673711 | 20 | lang:fr postal:H2X 1X6 address:QC | unknown |
| 29 | https://montreal.citynews.ca | 5000 | 8748600 | 14581002916200 | 20 | place:montreal | unknown |
| 30 | https://www.umoncton.ca | 10000 | 20638350 | 13758906879450 | 18 | lang:fr | unknown |
| 31 | https://cmontmorency.moodle.decclic.qc.ca | 5000 | 7970382 | 13283972656794 | 18 | tld:qc.ca | unknown |
| 32 | https://workauthority.ca | 5000 | 7600262 | 12667105866754 | 17 | address:QC | unknown |
| 33 | https://gvq.ca | 10000 | 18346843 | 12231234782281 | 16 | postal:G1V 2L2 address:QC | unknown |
| 34 | https://moodle.cslaval.qc.ca | 5000 | 7333529 | 12222550777843 | 16 | tld:qc.ca lang:fr | unknown |
| 35 | https://www.cage.ca | 10000 | 16765031 | 11176692921677 | 15 | lang:fr | unknown |
| 36 | https://www.remax-quebec.com | 5000 | 6627715 | 11046193875905 | 15 | place:quebec lang:fr | unknown |
| 37 | https://www.batonrouge.ca | 10000 | 16395653 | 10930440798551 | 15 | lang:fr-CA | unknown |
| 38 | https://cmaisonneuve.omnivox.ca | 5000 | 6540411 | 10900687180137 | 15 | lang:fr postal:H1X 2A2 address:QC | unknown |
| 39 | https://fr.leons.ca | 5000 | 6408572 | 10680955469524 | 14 | lang:fr postal:J2A 1B4 | unknown |
| 40 | https://champlaincollege-st-lambert.omnivox.ca | 10000 | 16002144 | 10668101334048 | 14 | lang:fr postal:J4P 3P2 address:QC | unknown |
| 41 | https://www.roomies.ca | 1000 | 1060476 | 10604760000000 | 14 | postal:H2M 1P6 address:QC | unknown |
| 42 | https://www.clairefrance.ca | 5000 | 5710034 | 9516725236678 | 13 | lang:fr | unknown |
| 43 | https://www.retraitequebec.gouv.qc.ca | 5000 | 5606058 | 9343431868686 | 13 | tld:qc.ca lang:fr | unknown |
| 44 | https://www.ordrepsy.qc.ca | 10000 | 13811341 | 9207565270447 | 12 | tld:qc.ca | unknown |
| 45 | https://www.aprilcornell.ca | 5000 | 5316902 | 8861505105634 | 12 | address:QC | unknown |
| 46 | https://journallesoir.ca | 10000 | 13038792 | 8692532346264 | 12 | lang:fr-CA | unknown |
| 47 | https://www.bsf.ca | 5000 | 5070518 | 8450865023506 | 11 | lang:fr | unknown |
| 48 | https://www.lumen.ca | 5000 | 5000630 | 8334385000210 | 11 | postal:H7P 5P9 address:QC | unknown |
| 49 | https://usito.usherbrooke.ca | 1000 | 832566 | 8325660000000 | 11 | lang:fr | unknown |
| 50 | https://www.clindoeil.ca | 5000 | 4872005 | 8120009957335 | 11 | lang:fr | unknown |

## Canada

| # | Origin | Rank | Bytes | Impact | t CO₂/year | Reason | Organization |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | https://www.walmartphotocentre.ca | 1000 | 26506044 | 265060440000000 | 360 | tld:ca | unknown |
| 2 | https://poshmark.ca | 1000 | 26155022 | 261550220000000 | 350 | tld:ca | unknown |
| 3 | https://www.tdsb.on.ca | 1000 | 24157354 | 241573540000000 | 320 | tld:ca | unknown |
| 4 | https://www.cargurus.ca | 1000 | 19374455 | 193744550000000 | 260 | tld:ca | unknown |
| 5 | https://tires.costco.ca | 1000 | 13972135 | 139721350000000 | 190 | tld:ca | unknown |
| 6 | https://www.kits.ca | 1000 | 13730441 | 137304410000000 | 180 | tld:ca | unknown |
| 7 | https://thebodyshop.ca | 1000 | 9281651 | 92816510000000 | 120 | tld:ca | unknown |
| 8 | https://www.marykay.ca | 10000 | 137857362 | 91904953952454 | 120 | tld:ca | unknown |
| 9 | https://www.alc.ca | 1000 | 8239438 | 82394380000000 | 110 | tld:ca | unknown |
| 10 | https://www.tangerine.ca | 1000 | 7949585 | 79495850000000 | 110 | tld:ca | unknown |
| 11 | https://www.saje.ca | 1000 | 7881582 | 78815820000000 | 110 | tld:ca | unknown |
| 12 | https://www.bestbuy.ca | 1000 | 7662873 | 76628730000000 | 100 | tld:ca | unknown |
| 13 | https://www.kia.ca | 1000 | 7529820 | 75298200000000 | 100 | tld:ca | KIA CANADA INC. |
| 14 | https://www.llbean.ca | 1000 | 7231636 | 72316360000000 | 97 | tld:ca | unknown |
| 15 | https://betty.ca | 1000 | 6598259 | 65982590000000 | 89 | tld:ca | unknown |
| 16 | https://www.bnnbloomberg.ca | 1000 | 6461739 | 64617390000000 | 87 | tld:ca | unknown |
| 17 | https://www.eventbrite.ca | 1000 | 6402227 | 64022270000000 | 86 | tld:ca | unknown |
| 18 | https://www.toronto.ca | 1000 | 6311646 | 63116460000000 | 85 | tld:ca | unknown |
| 19 | https://www.tsn.ca | 1000 | 6234248 | 62342480000000 | 84 | tld:ca | unknown |
| 20 | https://www.ctvnews.ca | 1000 | 6127430 | 61274300000000 | 82 | tld:ca | unknown |
| 21 | https://healthyhunger.ca | 1000 | 6064707 | 60647070000000 | 81 | tld:ca | unknown |
| 22 | https://www.footlocker.ca | 1000 | 6048375 | 60483750000000 | 81 | tld:ca | unknown |
| 23 | https://www.petsmart.ca | 1000 | 5733138 | 57331380000000 | 77 | tld:ca | unknown |
| 24 | https://www.audible.ca | 1000 | 5702397 | 57023970000000 | 77 | tld:ca | unknown |
| 25 | https://well.ca | 1000 | 5616856 | 56168560000000 | 75 | tld:ca | unknown |
| 26 | https://nssoccerleague.ca | 10000 | 81592748 | 54395192530916 | 73 | tld:ca | unknown |
| 27 | https://www.vevor.ca | 1000 | 5306819 | 53068190000000 | 71 | tld:ca | unknown |
| 28 | https://www.capitalone.ca | 1000 | 5248202 | 52482020000000 | 71 | tld:ca | unknown |
| 29 | https://www.kijiji.ca | 1000 | 5083510 | 50835100000000 | 68 | tld:ca | unknown |
| 30 | https://www.tsc.ca | 1000 | 4728070 | 47280700000000 | 64 | tld:ca | unknown |
| 31 | https://www.sunwing.ca | 1000 | 4643144 | 46431440000000 | 62 | tld:ca | unknown |
| 32 | https://www.indigo.ca | 1000 | 4595734 | 45957340000000 | 62 | tld:ca | unknown |
| 33 | https://www.nofrills.ca | 1000 | 4569248 | 45692480000000 | 61 | tld:ca | unknown |
| 34 | https://www.canadaluggagedepot.ca | 5000 | 26710296 | 44517168903432 | 60 | tld:ca | unknown |
| 35 | https://www.rakuten.ca | 1000 | 4445097 | 44450970000000 | 60 | tld:ca | unknown |
| 36 | https://houseofcards.ca | 5000 | 26606142 | 44343578868714 | 60 | tld:ca | unknown |
| 37 | https://oldnavy.gapcanada.ca | 1000 | 4277611 | 42776110000000 | 57 | tld:ca | unknown |
| 38 | https://ib.servus.ca | 1000 | 4258595 | 42585950000000 | 57 | tld:ca | unknown |
| 39 | https://www.realcanadiansuperstore.ca | 1000 | 4257072 | 42570720000000 | 57 | tld:ca | unknown |
| 40 | https://durhamcollege.ca | 5000 | 25336381 | 42227310112127 | 57 | tld:ca | unknown |
| 41 | https://www.oscarplusmcmaster.ca | 5000 | 25185681 | 41976143395227 | 56 | tld:ca | unknown |
| 42 | https://bananarepublic.gapcanada.ca | 1000 | 4169575 | 41695750000000 | 56 | tld:ca | unknown |
| 43 | https://www.costcobusinesscentre.ca | 1000 | 3825632 | 38256320000000 | 51 | tld:ca | unknown |
| 44 | https://moodle.tru.ca | 1000 | 3814109 | 38141090000000 | 51 | tld:ca | unknown |
| 45 | https://knix.ca | 1000 | 3736844 | 37368440000000 | 50 | tld:ca | unknown |
| 46 | https://www.skechers.ca | 1000 | 3414656 | 34146560000000 | 46 | tld:ca | unknown |
| 47 | https://www.sportsnet.ca | 1000 | 3368037 | 33680370000000 | 45 | tld:ca | unknown |
| 48 | https://www.manitobah.ca | 1000 | 3291185 | 32911850000000 | 44 | tld:ca | unknown |
| 49 | https://www.canadianappliance.ca | 1000 | 3204228 | 32042280000000 | 43 | tld:ca | unknown |
| 50 | https://courselink.uoguelph.ca | 1000 | 3168054 | 31680540000000 | 43 | tld:ca | unknown |
