# Discovery candidates 2026-10

Chrome UX Report, country CA, dataset 202610. File: https://raw.githubusercontent.com/InternetHealthReport/crux-top-lists-country/main/data/country/ca/202610.csv.gz.
Expansion order is Québec, then Canada, then the world. This file has the first two lists. An origin is Québec only for a documented signal: `.qc.ca` or `.quebec`, a Québec place label in the hostname, homepage `html lang` of `fr` or `fr-CA`, or a QC address or an H, G, or J postal code in the homepage or JSON-LD. Canada is every other `.ca` origin. Origins already in `data/sites.json` are left out.
Anchor assumption, once: the public model treats rank 1000 as 5,000,000 visits a month. Discovery uses the centre of that bracket, so a top-1000 origin is 10,000,000 visits a month, and a coarser bracket uses the same anchor at its own centre. The modelled score is that visit estimate times the median of 3 homepage loads. Yearly CO₂ in the tables is shown to 2 significant figures. The JSON keeps the full value.
Each load is PlumeBot, stopped at the load event, with robots.txt respected and no scroll. A page whose passes disagree by more than 20% is unstable and stays out of the top 50. Hosting is not known, so CO₂ uses the global grid for the data centre.
The organization is the current federal name only when the homepage states a `legalName` or a corporation number that matches exactly one active Corporations Canada record. Anything else is unknown.

Eligible 140283, loads 2681, scored 1833, robots skips 263, unusable 470, unstable 59, resolved 1.

## Québec

| #   | Origin                                                       | Rank  | Bytes    | Impact          | t CO₂/year | Reason                            | Organization |
| --- | ------------------------------------------------------------ | ----- | -------- | --------------- | ---------- | --------------------------------- | ------------ |
| 1   | https://www.alloprof.qc.ca                                   | 1000  | 18599707 | 185997070000000 | 250        | tld:qc.ca lang:fr                 | unknown      |
| 2   | https://www.recettes.qc.ca                                   | 1000  | 11334593 | 113345930000000 | 150        | tld:qc.ca                         | unknown      |
| 3   | https://moodle.sainteanne.ca                                 | 5000  | 54835687 | 91392829945229  | 120        | lang:fr                           | unknown      |
| 4   | https://www.viarail.ca                                       | 1000  | 7426336  | 74263360000000  | 100        | postal:G1K 3X2                    | unknown      |
| 5   | https://mediat.ca                                            | 5000  | 37713232 | 62855399237744  | 84         | lang:fr postal:J9T 2M3 address:QC | unknown      |
| 6   | https://www.centris.ca                                       | 1000  | 6072965  | 60729650000000  | 82         | lang:fr                           | unknown      |
| 7   | https://www.noovomoi.ca                                      | 1000  | 5866884  | 58668840000000  | 79         | lang:fr-CA                        | unknown      |
| 8   | https://www.blackcircles.ca                                  | 1000  | 5370468  | 53704680000000  | 72         | postal:J4V 2H6                    | unknown      |
| 9   | https://www.salutbonjour.ca                                  | 1000  | 5329158  | 53291580000000  | 72         | lang:fr                           | unknown      |
| 10  | https://www.metro.ca                                         | 1000  | 5054392  | 50543920000000  | 68         | lang:fr-CA                        | unknown      |
| 11  | https://www.rds.ca                                           | 1000  | 5045424  | 50454240000000  | 68         | lang:fr-CA                        | unknown      |
| 12  | https://www.985fm.ca                                         | 1000  | 4434872  | 44348720000000  | 60         | lang:fr                           | unknown      |
| 13  | https://www.royallepage.ca                                   | 1000  | 4175770  | 41757700000000  | 56         | address:QC                        | unknown      |
| 14  | https://www.7jours.ca                                        | 1000  | 3442141  | 34421410000000  | 46         | lang:fr                           | unknown      |
| 15  | https://www.bnc.ca                                           | 1000  | 3066964  | 30669640000000  | 41         | lang:fr                           | unknown      |
| 16  | https://www.retroaction.ca                                   | 1000  | 2785923  | 27859230000000  | 37         | lang:fr                           | unknown      |
| 17  | https://intelcom.ca                                          | 1000  | 2707818  | 27078180000000  | 36         | address:QC                        | unknown      |
| 18  | https://ena.etsmtl.ca                                        | 1000  | 2643094  | 26430940000000  | 36         | lang:fr                           | unknown      |
| 19  | https://www.bathandbodyworks.ca                              | 1000  | 2630486  | 26304860000000  | 35         | postal:H4R 3B2                    | unknown      |
| 20  | https://www.newlook.ca                                       | 10000 | 39089322 | 26059561029774  | 35         | postal:H7Y 0A6 address:QC         | unknown      |
| 21  | https://www.canac.ca                                         | 1000  | 2541371  | 25413710000000  | 34         | lang:fr postal:G2E 5W2 address:QC | unknown      |
| 22  | https://www.journalexpress.ca                                | 5000  | 12859088 | 21431817619696  | 29         | lang:fr-CA                        | unknown      |
| 23  | https://ena01.uqam.ca                                        | 1000  | 2002472  | 20024720000000  | 27         | lang:fr                           | unknown      |
| 24  | https://www.24heures.ca                                      | 10000 | 29075213 | 19383485025071  | 26         | lang:fr                           | unknown      |
| 25  | https://moodle.frab.ca                                       | 5000  | 11324438 | 18874067108146  | 25         | lang:fr                           | unknown      |
| 26  | https://referencesfrancisation.immigration-quebec.gouv.qc.ca | 5000  | 10335608 | 17226016778536  | 23         | tld:qc.ca place:quebec lang:fr    | unknown      |
| 27  | https://www.gatineau.ca                                      | 5000  | 10218980 | 17031636739660  | 23         | place:gatineau lang:fr-CA         | unknown      |
| 28  | https://www.brunet.ca                                        | 5000  | 10160991 | 16934988386997  | 23         | lang:fr                           | unknown      |
| 29  | https://fr.leons.ca                                          | 5000  | 10157723 | 16929541719241  | 23         | lang:fr postal:J2A 1B4            | unknown      |
| 30  | https://forces.ca                                            | 5000  | 9885300  | 16475503295100  | 22         | address:QC                        | unknown      |
| 31  | https://saaqclic.saaq.gouv.qc.ca                             | 1000  | 1574827  | 15748270000000  | 21         | tld:qc.ca lang:fr                 | unknown      |
| 32  | https://montreal.citynews.ca                                 | 5000  | 9100825  | 15168044700275  | 20         | place:montreal                    | unknown      |
| 33  | https://journallesoir.ca                                     | 5000  | 8920750  | 14867919640250  | 20         | lang:fr-CA                        | unknown      |
| 34  | https://cvm.omnivox.ca                                       | 10000 | 22061052 | 14707375353684  | 20         | lang:fr postal:H2X 1X6 address:QC | unknown      |
| 35  | https://moodle.uontario.ca                                   | 5000  | 8439328  | 14065549479776  | 19         | lang:fr                           | unknown      |
| 36  | https://bonpourtoi.ca                                        | 5000  | 8381734  | 13969559460578  | 19         | lang:fr-CA                        | unknown      |
| 37  | https://saaq.gouv.qc.ca                                      | 1000  | 1317192  | 13171920000000  | 18         | tld:qc.ca                         | unknown      |
| 38  | https://workauthority.ca                                     | 5000  | 7673502  | 12789172557834  | 17         | address:QC                        | unknown      |
| 39  | https://monportail.uqam.ca                                   | 5000  | 7364891  | 12274820788297  | 16         | lang:fr                           | unknown      |
| 40  | https://www.roomies.ca                                       | 1000  | 1172955  | 11729550000000  | 16         | postal:H3H 2T5 address:QC         | unknown      |
| 41  | https://www.cage.ca                                          | 10000 | 16823364 | 11215581607788  | 15         | lang:fr                           | unknown      |
| 42  | https://www.remax-quebec.com                                 | 5000  | 6606395  | 11010660535465  | 15         | place:quebec lang:fr              | unknown      |
| 43  | https://cmaisonneuve.omnivox.ca                              | 5000  | 6567684  | 10946142189228  | 15         | lang:fr postal:H1X 2A2 address:QC | unknown      |
| 44  | https://www.batonrouge.ca                                    | 10000 | 16331298 | 10887537443766  | 15         | lang:fr-CA                        | unknown      |
| 45  | https://champlaincollege-st-lambert.omnivox.ca               | 10000 | 16033223 | 10688820677741  | 14         | lang:fr postal:J4P 3P2 address:QC | unknown      |
| 46  | https://authentification.quebec.ca                           | 1000  | 984469   | 9844690000000   | 13         | place:quebec lang:fr              | unknown      |
| 47  | https://www.retraitequebec.gouv.qc.ca                        | 5000  | 5622276  | 9370461874092   | 13         | tld:qc.ca lang:fr                 | unknown      |
| 48  | https://www.lavoixdelest.ca                                  | 5000  | 5553915  | 9256526851305   | 12         | lang:fr                           | unknown      |
| 49  | https://www.ordrepsy.qc.ca                                   | 10000 | 13800714 | 9200480600238   | 12         | tld:qc.ca                         | unknown      |
| 50  | https://cfl.ca                                               | 5000  | 5367304  | 8945508455768   | 12         | postal:J5Z 6U8                    | unknown      |

## Canada

| #   | Origin                                 | Rank  | Bytes    | Impact          | t CO₂/year | Reason | Organization    |
| --- | -------------------------------------- | ----- | -------- | --------------- | ---------- | ------ | --------------- |
| 1   | https://www.tdsb.on.ca                 | 1000  | 37532376 | 375323760000000 | 500        | tld:ca | unknown         |
| 2   | https://poshmark.ca                    | 1000  | 28839317 | 288393170000000 | 390        | tld:ca | unknown         |
| 3   | https://www.walmartphotocentre.ca      | 1000  | 26271191 | 262711910000000 | 350        | tld:ca | unknown         |
| 4   | https://betty.ca                       | 1000  | 19637049 | 196370490000000 | 260        | tld:ca | unknown         |
| 5   | https://www.cargurus.ca                | 1000  | 19297128 | 192971280000000 | 260        | tld:ca | unknown         |
| 6   | https://chl.ca                         | 1000  | 18350182 | 183501820000000 | 250        | tld:ca | unknown         |
| 7   | https://oldnavy.gapcanada.ca           | 1000  | 9963240  | 99632400000000  | 130        | tld:ca | unknown         |
| 8   | https://tires.costco.ca                | 1000  | 9770107  | 97701070000000  | 130        | tld:ca | unknown         |
| 9   | https://www.alc.ca                     | 1000  | 8670823  | 86708230000000  | 120        | tld:ca | unknown         |
| 10  | https://www.tangerine.ca               | 1000  | 8491238  | 84912380000000  | 110        | tld:ca | unknown         |
| 11  | https://www.llbean.ca                  | 1000  | 8086500  | 80865000000000  | 110        | tld:ca | unknown         |
| 12  | https://www.kia.ca                     | 1000  | 7542840  | 75428400000000  | 100        | tld:ca | KIA CANADA INC. |
| 13  | https://www.canadapost-postescanada.ca | 1000  | 7286647  | 72866470000000  | 98         | tld:ca | unknown         |
| 14  | https://www.bnnbloomberg.ca            | 1000  | 6870788  | 68707880000000  | 92         | tld:ca | unknown         |
| 15  | https://canadashops.ca                 | 5000  | 36419116 | 60698538806372  | 82         | tld:ca | unknown         |
| 16  | https://healthyhunger.ca               | 1000  | 6059973  | 60599730000000  | 81         | tld:ca | unknown         |
| 17  | https://www.tsc.ca                     | 1000  | 5713319  | 57133190000000  | 77         | tld:ca | unknown         |
| 18  | https://www.audible.ca                 | 1000  | 5690301  | 56903010000000  | 76         | tld:ca | unknown         |
| 19  | https://store.401games.ca              | 1000  | 5688228  | 56882280000000  | 76         | tld:ca | unknown         |
| 20  | https://www.vevor.ca                   | 1000  | 5652061  | 56520610000000  | 76         | tld:ca | unknown         |
| 21  | https://well.ca                        | 1000  | 5628941  | 56289410000000  | 76         | tld:ca | unknown         |
| 22  | https://www.ctvnews.ca                 | 1000  | 5272043  | 52720430000000  | 71         | tld:ca | unknown         |
| 23  | https://www.capitalone.ca              | 1000  | 4946350  | 49463500000000  | 66         | tld:ca | unknown         |
| 24  | https://www.sunwing.ca                 | 1000  | 4891549  | 48915490000000  | 66         | tld:ca | unknown         |
| 25  | https://students.senecapolytechnic.ca  | 5000  | 28290494 | 47150832763498  | 63         | tld:ca | unknown         |
| 26  | https://www.canadaluggagedepot.ca      | 5000  | 27610524 | 46017549203508  | 62         | tld:ca | unknown         |
| 27  | https://www.indigo.ca                  | 1000  | 4515704  | 45157040000000  | 61         | tld:ca | unknown         |
| 28  | https://www.kijiji.ca                  | 1000  | 4482051  | 44820510000000  | 60         | tld:ca | unknown         |
| 29  | https://cheknews.ca                    | 1000  | 4301036  | 43010360000000  | 58         | tld:ca | unknown         |
| 30  | https://ib.servus.ca                   | 1000  | 4264958  | 42649580000000  | 57         | tld:ca | unknown         |
| 31  | https://www.jysk.ca                    | 1000  | 4252741  | 42527410000000  | 57         | tld:ca | unknown         |
| 32  | https://www.oscarplusmcmaster.ca       | 5000  | 25185777 | 41976303395259  | 56         | tld:ca | unknown         |
| 33  | https://www.costco.ca                  | 1000  | 4081958  | 40819580000000  | 55         | tld:ca | unknown         |
| 34  | https://standardbredcanada.ca          | 1000  | 4064282  | 40642820000000  | 55         | tld:ca | unknown         |
| 35  | https://www.canadianappliance.ca       | 1000  | 3908092  | 39080920000000  | 53         | tld:ca | unknown         |
| 36  | https://www.costcobusinesscentre.ca    | 1000  | 3857011  | 38570110000000  | 52         | tld:ca | unknown         |
| 37  | https://moodle.tru.ca                  | 1000  | 3817017  | 38170170000000  | 51         | tld:ca | unknown         |
| 38  | https://houseofcards.ca                | 5000  | 22302829 | 37171389100943  | 50         | tld:ca | unknown         |
| 39  | https://powersports.honda.ca           | 10000 | 55614770 | 37076531871590  | 50         | tld:ca | unknown         |
| 40  | https://www.wayfair.ca                 | 1000  | 3632767  | 36327670000000  | 49         | tld:ca | unknown         |
| 41  | https://shop.staplescopyandprint.ca    | 5000  | 20736246 | 34560416912082  | 46         | tld:ca | unknown         |
| 42  | https://www.staplescopyandprint.ca     | 5000  | 20676132 | 34460226892044  | 46         | tld:ca | unknown         |
| 43  | https://courselink.uoguelph.ca         | 1000  | 3294221  | 32942210000000  | 44         | tld:ca | unknown         |
| 44  | https://www.sportsnet.ca               | 1000  | 3279388  | 32793880000000  | 44         | tld:ca | unknown         |
| 45  | https://www.crlaurence.ca              | 10000 | 48422388 | 32281608140796  | 43         | tld:ca | unknown         |
| 46  | https://www.brightpics.ca              | 5000  | 18688274 | 31147129562758  | 42         | tld:ca | unknown         |
| 47  | https://thegundealer.ca                | 5000  | 17802567 | 29670950934189  | 40         | tld:ca | unknown         |
| 48  | https://www.autotrader.ca              | 1000  | 2922831  | 29228310000000  | 39         | tld:ca | unknown         |
| 49  | https://hockeysuperleague.ca           | 10000 | 43157018 | 28771359719006  | 39         | tld:ca | unknown         |
| 50  | https://www.fidelity.ca                | 5000  | 16805372 | 28008958935124  | 38         | tld:ca | unknown         |
