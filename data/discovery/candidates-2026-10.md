# Discovery candidates 2026-10

Chrome UX Report, country CA, dataset 202610. File: https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main/data/country/ca/202610.csv.gz.
Expansion order is Québec, then Canada, then the world. This file has the first two lists. An origin is Québec only for a documented signal: `.qc.ca` or `.quebec`, a Québec place label in the hostname, homepage `html lang` of `fr` or `fr-CA`, or a QC address or an H, G, or J postal code in the homepage or JSON-LD. Canada is every other `.ca` origin. Origins already in `data/sites.json` are left out.
Anchor assumption, once: the public model treats rank 1000 as 5,000,000 visits a month. Discovery uses the centre of that bracket, so a top-1000 origin is 10,000,000 visits a month, and a coarser bracket uses the same anchor at its own centre. The modelled score is that visit estimate times the median of 3 homepage loads. Yearly CO₂ in the tables is shown to 2 significant figures. The JSON keeps the full value.
Each load is PlumeBot, stopped at the load event, with robots.txt respected and no scroll. A page whose passes disagree by more than 20% is unstable and stays out of the top 50. Hosting is not known, so CO₂ uses the global grid for the data centre.
The organization is the current federal name only when the homepage states a `legalName` or a corporation number that matches exactly one active Corporations Canada record. Anything else is unknown.

Eligible 140283, loads 2683, scored 1852, robots skips 261, unusable 457, unstable 58, resolved 2.

## Québec

| # | Origin | Rank | Bytes | Impact | t CO₂/year | Reason | Organization |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | https://chl.ca | 1000 | 20913235 | 209132350000000 | 280 | address:QC | unknown |
| 2 | https://www.alloprof.qc.ca | 1000 | 18571218 | 185712180000000 | 250 | tld:qc.ca lang:fr | unknown |
| 3 | https://www.recettes.qc.ca | 1000 | 11457520 | 114575200000000 | 150 | tld:qc.ca | unknown |
| 4 | https://www.leons.ca | 1000 | 10182060 | 101820600000000 | 140 | postal:J2A 1B4 | unknown |
| 5 | https://moodle.sainteanne.ca | 5000 | 54835865 | 91393126611955 | 120 | lang:fr | unknown |
| 6 | https://www.sail.ca | 1000 | 8075534 | 80755340000000 | 110 | postal:H7P 4J7 address:QC | unknown |
| 7 | https://www.viarail.ca | 1000 | 7331657 | 73316570000000 | 99 | postal:G1K 3X2 | unknown |
| 8 | https://dragonflyshipping.ca | 1000 | 6810841 | 68108410000000 | 92 | address:QC | unknown |
| 9 | https://intelcom.ca | 1000 | 6787464 | 67874640000000 | 91 | address:QC | unknown |
| 10 | https://mediat.ca | 5000 | 37725681 | 62876147575227 | 84 | lang:fr postal:J9T 2M3 address:QC | unknown |
| 11 | https://www.centris.ca | 1000 | 6062311 | 60623110000000 | 81 | lang:fr | unknown |
| 12 | https://www.simons.ca | 1000 | 5855513 | 58555130000000 | 79 | address:QC | unknown |
| 13 | https://www.noovomoi.ca | 1000 | 5620249 | 56202490000000 | 76 | lang:fr-CA | unknown |
| 14 | https://www.rds.ca | 1000 | 5093662 | 50936620000000 | 68 | lang:fr-CA | unknown |
| 15 | https://www.metro.ca | 1000 | 5082673 | 50826730000000 | 68 | lang:fr-CA | unknown |
| 16 | https://www.salutbonjour.ca | 1000 | 5007045 | 50070450000000 | 67 | lang:fr | unknown |
| 17 | https://www.blackcircles.ca | 1000 | 4519589 | 45195890000000 | 61 | postal:J4V 2H6 | unknown |
| 18 | https://www.985fm.ca | 1000 | 4349768 | 43497680000000 | 58 | lang:fr | unknown |
| 19 | https://www.7jours.ca | 1000 | 3469748 | 34697480000000 | 47 | lang:fr | unknown |
| 20 | https://www.bnc.ca | 1000 | 3068290 | 30682900000000 | 41 | lang:fr | unknown |
| 21 | https://www.autotrader.ca | 1000 | 2884534 | 28845340000000 | 39 | postal:J4B 5Z5 | unknown |
| 22 | https://www.bathandbodyworks.ca | 1000 | 2721407 | 27214070000000 | 37 | postal:H4R 3B2 | unknown |
| 23 | https://ena.etsmtl.ca | 1000 | 2643212 | 26432120000000 | 36 | lang:fr | unknown |
| 24 | https://meteo.gc.ca | 1000 | 2156131 | 21561310000000 | 29 | lang:fr | unknown |
| 25 | https://www.gatineau.ca | 5000 | 12930270 | 21550454310090 | 29 | place:gatineau lang:fr-CA | unknown |
| 26 | https://saaq.gouv.qc.ca | 1000 | 1975817 | 19758170000000 | 27 | tld:qc.ca lang:fr | unknown |
| 27 | https://www.24heures.ca | 10000 | 29567258 | 19711515189086 | 26 | lang:fr | unknown |
| 28 | https://www.journalexpress.ca | 5000 | 11552869 | 19254785517623 | 26 | lang:fr-CA | unknown |
| 29 | https://moodle.frab.ca | 5000 | 11324572 | 18874290441524 | 25 | lang:fr | unknown |
| 30 | https://ena01.uqam.ca | 1000 | 1881218 | 18812180000000 | 25 | lang:fr | unknown |
| 31 | https://referencesfrancisation.immigration-quebec.gouv.qc.ca | 5000 | 10335226 | 17225380111742 | 23 | tld:qc.ca place:quebec lang:fr | unknown |
| 32 | https://fr.leons.ca | 5000 | 10222390 | 17037320074130 | 23 | lang:fr postal:J2A 1B4 | unknown |
| 33 | https://www.brunet.ca | 5000 | 10159892 | 16933156719964 | 23 | lang:fr | unknown |
| 34 | https://saaqclic.saaq.gouv.qc.ca | 1000 | 1574343 | 15743430000000 | 21 | tld:qc.ca lang:fr | unknown |
| 35 | https://journallesoir.ca | 5000 | 8965920 | 14943202988640 | 20 | lang:fr-CA | unknown |
| 36 | https://cvm.omnivox.ca | 10000 | 22039066 | 14692718013022 | 20 | lang:fr postal:H2X 1X6 address:QC | unknown |
| 37 | https://moodle.uontario.ca | 5000 | 8467968 | 14113282822656 | 19 | lang:fr | unknown |
| 38 | https://montreal.citynews.ca | 5000 | 8225387 | 13708981075129 | 18 | place:montreal | unknown |
| 39 | https://bonpourtoi.ca | 5000 | 7798006 | 12996679266002 | 17 | lang:fr-CA | unknown |
| 40 | https://workauthority.ca | 5000 | 7346843 | 12244740782281 | 16 | address:QC | unknown |
| 41 | https://arsenalsports.ca | 5000 | 7246907 | 12078180748969 | 16 | lang:fr postal:J4P 2J6 address:QC | ARSENAL MEDIA INC. |
| 42 | https://gvq.ca | 10000 | 17911297 | 11940870637099 | 16 | postal:G1V 2L2 address:QC | unknown |
| 43 | https://www.batonrouge.ca | 10000 | 17294746 | 11529836431582 | 15 | lang:fr-CA | unknown |
| 44 | https://www.bell.ca | 1000 | 1108952 | 11089520000000 | 15 | postal:H3E 3B3 | unknown |
| 45 | https://cmaisonneuve.omnivox.ca | 5000 | 6564021 | 10940037188007 | 15 | lang:fr postal:H1X 2A2 address:QC | unknown |
| 46 | https://www.remax-quebec.com | 5000 | 6559249 | 10932083853083 | 15 | place:quebec lang:fr | unknown |
| 47 | https://champlaincollege-st-lambert.omnivox.ca | 10000 | 15985331 | 10656892661777 | 14 | lang:fr postal:J4P 3P2 address:QC | unknown |
| 48 | https://authentification.quebec.ca | 1000 | 982651 | 9826510000000 | 13 | place:quebec lang:fr | unknown |
| 49 | https://www.retraitequebec.gouv.qc.ca | 5000 | 5751899 | 9586500250633 | 13 | tld:qc.ca lang:fr | unknown |
| 50 | https://www.ordrepsy.qc.ca | 10000 | 13811865 | 9207914603955 | 12 | tld:qc.ca | unknown |

## Canada

| # | Origin | Rank | Bytes | Impact | t CO₂/year | Reason | Organization |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | https://poshmark.ca | 1000 | 33425003 | 334250030000000 | 450 | tld:ca | unknown |
| 2 | https://www.walmartphotocentre.ca | 1000 | 25979046 | 259790460000000 | 350 | tld:ca | unknown |
| 3 | https://www.wayfair.ca | 1000 | 19914676 | 199146760000000 | 270 | tld:ca | unknown |
| 4 | https://www.cargurus.ca | 1000 | 19628614 | 196286140000000 | 260 | tld:ca | unknown |
| 5 | https://betty.ca | 1000 | 13599966 | 135999660000000 | 180 | tld:ca | unknown |
| 6 | https://www.tdsb.on.ca | 1000 | 12579576 | 125795760000000 | 170 | tld:ca | unknown |
| 7 | https://tires.costco.ca | 1000 | 9773219 | 97732190000000 | 130 | tld:ca | unknown |
| 8 | https://www.alc.ca | 1000 | 8508546 | 85085460000000 | 110 | tld:ca | unknown |
| 9 | https://www.oddbunch.ca | 5000 | 50068079 | 83446815022693 | 110 | tld:ca | unknown |
| 10 | https://www.tangerine.ca | 1000 | 8221334 | 82213340000000 | 110 | tld:ca | unknown |
| 11 | https://www.llbean.ca | 1000 | 8071308 | 80713080000000 | 110 | tld:ca | unknown |
| 12 | https://www.canadapost-postescanada.ca | 1000 | 7638446 | 76384460000000 | 100 | tld:ca | unknown |
| 13 | https://www.bestbuy.ca | 1000 | 7625541 | 76255410000000 | 100 | tld:ca | unknown |
| 14 | https://www.kia.ca | 1000 | 7402727 | 74027270000000 | 99 | tld:ca | KIA CANADA INC. |
| 15 | https://careers.loblaw.ca | 5000 | 42577486 | 70962490859162 | 95 | tld:ca | unknown |
| 16 | https://www.bnnbloomberg.ca | 1000 | 6487541 | 64875410000000 | 87 | tld:ca | unknown |
| 17 | https://store.401games.ca | 1000 | 6474611 | 64746110000000 | 87 | tld:ca | unknown |
| 18 | https://healthyhunger.ca | 1000 | 6059904 | 60599040000000 | 81 | tld:ca | unknown |
| 19 | https://www.walmart.ca | 1000 | 6044354 | 60443540000000 | 81 | tld:ca | unknown |
| 20 | https://www.audible.ca | 1000 | 5757143 | 57571430000000 | 77 | tld:ca | unknown |
| 21 | https://well.ca | 1000 | 5676722 | 56767220000000 | 76 | tld:ca | unknown |
| 22 | https://www.sunwing.ca | 1000 | 5255402 | 52554020000000 | 71 | tld:ca | unknown |
| 23 | https://www.olg.ca | 1000 | 5192845 | 51928450000000 | 70 | tld:ca | unknown |
| 24 | https://www.ctvnews.ca | 1000 | 5180223 | 51802230000000 | 70 | tld:ca | unknown |
| 25 | https://powersports.honda.ca | 10000 | 75083508 | 50055697027836 | 67 | tld:ca | unknown |
| 26 | https://www.toyota.ca | 1000 | 4971838 | 49718380000000 | 67 | tld:ca | unknown |
| 27 | https://www.capitalone.ca | 1000 | 4943944 | 49439440000000 | 66 | tld:ca | unknown |
| 28 | https://www.kijiji.ca | 1000 | 4865069 | 48650690000000 | 65 | tld:ca | unknown |
| 29 | https://www.costco.ca | 1000 | 4786940 | 47869400000000 | 64 | tld:ca | unknown |
| 30 | https://www.canadaluggagedepot.ca | 5000 | 27925504 | 46542515975168 | 63 | tld:ca | unknown |
| 31 | https://www.tsc.ca | 1000 | 4484521 | 44845210000000 | 60 | tld:ca | unknown |
| 32 | https://www.jysk.ca | 1000 | 4466082 | 44660820000000 | 60 | tld:ca | unknown |
| 33 | https://standardbredcanada.ca | 1000 | 4340122 | 43401220000000 | 58 | tld:ca | unknown |
| 34 | https://www.indigo.ca | 1000 | 4323001 | 43230010000000 | 58 | tld:ca | unknown |
| 35 | https://ib.servus.ca | 1000 | 4270467 | 42704670000000 | 57 | tld:ca | unknown |
| 36 | https://www.skechers.ca | 1000 | 4245695 | 42456950000000 | 57 | tld:ca | unknown |
| 37 | https://www.oscarplusmcmaster.ca | 5000 | 25149976 | 41916635049992 | 56 | tld:ca | unknown |
| 38 | https://www.canadianappliance.ca | 1000 | 4175105 | 41751050000000 | 56 | tld:ca | unknown |
| 39 | https://www.realcanadiansuperstore.ca | 1000 | 4166437 | 41664370000000 | 56 | tld:ca | unknown |
| 40 | https://www.costcobusinesscentre.ca | 1000 | 4088030 | 40880300000000 | 55 | tld:ca | unknown |
| 41 | https://www.nofrills.ca | 1000 | 4029734 | 40297340000000 | 54 | tld:ca | unknown |
| 42 | https://moodle.tru.ca | 1000 | 3816958 | 38169580000000 | 51 | tld:ca | unknown |
| 43 | https://houseofcards.ca | 5000 | 22300177 | 37166969100059 | 50 | tld:ca | unknown |
| 44 | https://shop.staplescopyandprint.ca | 5000 | 20753388 | 34588986917796 | 46 | tld:ca | unknown |
| 45 | https://www.staplescopyandprint.ca | 5000 | 20670636 | 34451066890212 | 46 | tld:ca | unknown |
| 46 | https://durhamcollege.ca | 5000 | 20616319 | 34360538538773 | 46 | tld:ca | unknown |
| 47 | https://www.crlaurence.ca | 10000 | 48418551 | 32279050139517 | 43 | tld:ca | unknown |
| 48 | https://students.senecapolytechnic.ca | 5000 | 19329967 | 32216618109989 | 43 | tld:ca | unknown |
| 49 | https://www.fidelity.ca | 5000 | 18373141 | 30621907791047 | 41 | tld:ca | unknown |
| 50 | https://courselink.uoguelph.ca | 1000 | 3039849 | 30398490000000 | 41 | tld:ca | unknown |
