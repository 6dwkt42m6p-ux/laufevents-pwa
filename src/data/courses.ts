import type { Distance } from '../../shared/types'
import raw from './profiles.json'

export interface CourseProfile { year: number; source: string; basis: 'model' | 'track' | 'official'; heights: number[] }
export interface Course {
  terrain: 'flach' | 'wellig' | 'hügelig'
  summary: string
  points: string[]
  /** Einschränkung zur Strecke oder zum Profil, steht hervorgehoben über der Grafik. */
  notice?: string
  /** Beschriftete Stellen im Höhenprofil. */
  marks?: { km: number; label: string }[]
  sources: { label: string; url: string }[]
}

const profiles = raw as Record<string, CourseProfile | undefined>
export const courseProfile = (raceId: string) => profiles[raceId]
export const courseOf = (raceId: string): Course | undefined => COURSES[raceId]
export const kilometres = (distance: Distance) => (distance === 'HM' ? 21.0975 : 42.195)

const source = (label: string, url: string) => ({ label, url })
const index = (slug: string) => source('Marathon Index', `https://marathon-index.com/races/${slug}/course/`)

/** Von Hand gepflegt: nur, was auf den genannten Seiten steht oder am Profil abzulesen ist (Stand 23.12.2026). */
export const COURSES: Record<string, Course> = {
  'berlin-marathon': {
    terrain: 'flach',
    summary: 'Flacher Rundkurs, auf dem mehr Weltrekorde gelaufen wurden als auf jeder anderen Marathonstrecke.',
    points: [
      'Start auf der Straße des 17. Juni, zu Beginn durch den Tiergarten.',
      'Ohne Hügel gibt die Strecke kein Tempo vor: Wer auf den lauten, breiten Straßen überzieht, merkt es ab km 30.',
    ],
    sources: [source('RunnersConnect', 'https://runnersconnect.net/race-guides/berlin-marathon-pace-calculator/')],
  },
  'berlin-halbmarathon': {
    terrain: 'flach',
    summary: 'Zwischen tiefstem und höchstem Punkt liegen laut Veranstalter nur 4,3 m.',
    points: [
      'Start an der Siegessäule, Ziel am Brandenburger Tor.',
      'Vorbei an Schloss Charlottenburg (km 3), Ku’damm (km 6), Potsdamer Brücke (km 12) und Gendarmenmarkt (km 15).',
      'Höchster Punkt ist der Alexanderplatz bei km 17,5.',
    ],
    sources: [source('Veranstalter', 'https://www.generali-berliner-halbmarathon.de/en/your-race/course/description-elevation-profile')],
  },
  'hamburg-marathon': {
    terrain: 'wellig',
    summary: 'Laut Veranstalter schnell und nahezu topfeben, mit kleinen Rampen.',
    points: [
      'Über die Reeperbahn, an Elbe und Hafen entlang, durch den Wallringtunnel und an die Alster.',
      'Nördlichster Punkt ist Am Hasenberge in Ohlsdorf. Von dort sind es noch 12 km bis ins Ziel.',
      'Start und Ziel an der Messe.',
    ],
    sources: [source('Veranstalter', 'https://haspa-marathon-hamburg.de/strecke/')],
  },
  'hamburg-halbmarathon': {
    terrain: 'flach',
    summary: 'Flacher Rundkurs durch Wandsbek, abseits der Postkartenmotive an Alster und Elbe.',
    points: [
      'Start und Ziel auf der Wandsbeker Marktstraße.',
      'Einkaufsstraßen, Wohnviertel und Parks statt Innenstadt.',
    ],
    sources: [
      source('Veranstalter', 'https://www.halb-marathon.hamburg/strecke/'),
      source('Hamburg Tourismus', 'https://www.hamburg.com/visitors/events/sports/psd-bank-half-marathon-hamburg-1216616'),
    ],
  },
  'koeln-marathon': {
    terrain: 'flach',
    summary: 'Flach und schnell: erst am Rhein entlang, dann sternförmig durch die Innenstadt.',
    points: [
      'Start in Deutz auf der rechten Rheinseite, Ziel auf der Komödienstraße am Dom.',
      'Durch Rodenkirchen, Lindenthal, Ehrenfeld und Nippes.',
    ],
    sources: [index('cologne-marathon'), source('Runner’s World', 'https://www.runnersworld.de/laufkalender/koelnmarathon/')],
  },
  'koeln-halbmarathon': {
    terrain: 'flach',
    summary: 'Flach, von Deutz über den Rhein in die Innenstadt.',
    points: ['Läuft am selben Tag wie der Marathon.'],
    notice: 'Das Profil stammt von der Strecke 2023. Neuere Streckendaten waren nicht zu finden.',
    sources: [index('cologne-marathon')],
  },
  'frankfurt-marathon': {
    terrain: 'flach',
    summary: 'Schneller Rundkurs auf beiden Seiten des Mains mit Zieleinlauf in der Halle.',
    points: [
      'Zu Beginn durch die Innenstadt mit Blick auf die Skyline, dann über Sachsenhausen nach Höchst.',
      'Zurück geht es auf der Mainzer Landstraße.',
      'Der Veranstalter nennt 27,8 m Höhenunterschied auf der ganzen Strecke.',
      'Ziel ist die Festhalle, auf dem roten Teppich.',
    ],
    sources: [source('Veranstalter', 'https://www.frankfurt-marathon.com/en/yourrun/marathon/course/')],
  },
  'muenchen-marathon': {
    terrain: 'flach',
    summary: 'Eine große Runde ab Olympiapark, mit dem höchsten Punkt im Werksviertel.',
    points: [
      'Über Siegestor, Odeonsplatz und Marienplatz, durch den Englischen Garten und das Werksviertel.',
      'Tiefster Punkt ist die Osterwaldstraße (508 m), höchster das Werksviertel (533 m).',
    ],
    notice: 'Ab 2027 richtet ein neuer Veranstalter den Lauf aus. Das Profil zeigt die Strecke 2025.',
    sources: [
      source('muenchen.de', 'https://www.muenchen.de/veranstaltungen/sport/marathon-muenchen-2026'),
      source('Veranstalter bis 2026', 'https://marathonmuenchen.org/en/new-route-more-city-flair/'),
    ],
  },
  'muenchen-halbmarathon': {
    terrain: 'flach',
    summary: 'Vom Olympiapark durch die Innenstadt und zurück.',
    points: ['Wendepunkt am Sendlinger Tor, zurück über Rindermarkt und Siegestor.'],
    notice: 'Beschrieben ist die Strecke seit 2025. Ab 2027 richtet ein neuer Veranstalter den Lauf aus.',
    sources: [source('Veranstalter bis 2026', 'https://marathonmuenchen.org/en/new-route-more-city-flair/')],
  },
  'wien-marathon': {
    terrain: 'wellig',
    summary: 'Von der Reichsbrücke zur Ringstraße, mit einem langen, sanften Anstieg im ersten Drittel.',
    points: [
      'Der Veranstalter nennt 44 m Höhendifferenz. Bergauf geht es vor allem auf der Linken Wienzeile Richtung Schönbrunn.',
      'Bei km 20,3 trennen sich Halbmarathon und Marathon.',
      'Flach und gerade ist die Prater Hauptallee, auf der Eliud Kipchoge den Marathon unter zwei Stunden lief.',
      'Ziel auf der Ringstraße zwischen Burgtheater und Rathausplatz.',
    ],
    sources: [source('Veranstalter', 'https://www.vienna-marathon.com/?go=course')],
  },
  'wien-halbmarathon': {
    terrain: 'wellig',
    summary: 'Die erste Hälfte des Marathons, samt dem Anstieg Richtung Schönbrunn.',
    points: [
      'Gemeinsamer Start mit dem Marathon an der Reichsbrücke. Bei km 20,3 trennen sich die Felder.',
      'Nach dem höchsten Punkt bei Schönbrunn geht es überwiegend leicht bergab.',
      'Ziel auf der Ringstraße zwischen Burgtheater und Rathausplatz.',
    ],
    sources: [source('Veranstalter', 'https://www.vienna-marathon.com/?go=course')],
  },
  'amsterdam-marathon': {
    terrain: 'flach',
    summary: 'Flach und schnell, teils auf der olympischen Strecke von 1928.',
    points: [
      'Start und Ziel am Olympiastadion von 1928.',
      'Ein langes Stück führt an der Amstel entlang, vorbei an Landhäusern und Windmühlen.',
      'Durch den Vondelpark und am Rijksmuseum vorbei.',
    ],
    sources: [source('Veranstalter', 'https://www.tcsamsterdammarathon.nl/en/participants/tcs-marathon'), index('amsterdam-half-marathon')],
  },
  'amsterdam-halbmarathon': {
    terrain: 'flach',
    summary: 'Flach, Start am Nachmittag und Ziel im Olympiastadion.',
    points: [
      'Vom Stadionweg über Churchilllaan und Rijnstraat, dann auf der Utrechtsebrug über die Amstel.',
      'Weiter durch Watergraafsmeer und Zeeburg, danach auf der Marathonstrecke zum Stadion.',
    ],
    notice: 'Das Profil stammt von der Strecke 2021. Neuere Streckendaten waren nicht zu finden.',
    sources: [index('amsterdam-half-marathon')],
  },
  'kopenhagen-marathon': {
    terrain: 'flach',
    summary: 'Flach, mit langen Geraden und wenigen, weichen Kurven.',
    points: [
      'Durch Innenstadt, Østerbro, Christianshavn, Vesterbro, Nørrebro und Frederiksberg.',
      'Kleine Steigungen laut Streckenvermesser: Dybbølsbro nach km 30 und Vordingborggade nach km 40.',
    ],
    sources: [
      source('Veranstalter', 'https://copenhagenmarathon.dk/en/the-course/'),
      source('Streckenvermesser', 'https://copenhagenmarathon.dk/en/?p=25491'),
    ],
  },
  'kopenhagen-halbmarathon': {
    terrain: 'flach',
    summary: 'Schnelle Strecke durch Kopenhagen und Frederiksberg mit sehr großem Starterfeld.',
    points: ['Start auf dem Jagtvej in Østerbro.', 'Der Streckenrekord der Männer steht bei 58:01 (2019).'],
    sources: [source('Veranstalter', 'https://cphhalf.dk/en/'), index('copenhagen-half-marathon')],
  },
  'prag-halbmarathon': {
    terrain: 'flach',
    summary: 'Runde durch das historische Zentrum, großenteils am Fluss.',
    points: [
      'Rund 13 km führen direkt an der Moldau entlang, viermal geht es über den Fluss.',
      'Vorbei an Národní třída, Altstädter Ring und Pariser Straße.',
      'Start und Ziel am Bubenské nábřeží in Holešovice.',
    ],
    sources: [index('prague-half-marathon'), source('Veranstalter', 'https://www.runczech.com/en/events/generali-prague-half-marathon-2027-2')],
  },
  'valencia-marathon': {
    terrain: 'flach',
    summary: 'Laut Veranstalter völlig flach auf Meereshöhe und auf Rekorde ausgelegt.',
    points: [
      'Breite Alleen und ein Abschnitt durch die historische Altstadt.',
      'Das Ziel liegt auf einem Steg über dem Wasser in der Stadt der Künste und Wissenschaften.',
    ],
    sources: [source('Veranstalter', 'https://www.valenciaciudaddelrunning.com/en/marathon/presentation/')],
  },
  'valencia-halbmarathon': {
    terrain: 'flach',
    summary: 'Weltrekordstrecke: 57:30 (Männer, 2024) und 1:02:52 (Frauen, 2021) wurden hier gelaufen.',
    points: [
      'Start und Ziel lagen 2026 an der Avinguda dels Tarongers im Universitätsviertel.',
      'Ende Oktober ist es oft noch warm. Der erste Start um 8:25 Uhr ist die kühlste Zeit.',
    ],
    notice: 'Das Profil stammt von der Strecke 2023. Neuere Streckendaten waren nicht zu finden.',
    sources: [index('valencia-half-marathon')],
  },
  'paris-marathon': {
    terrain: 'wellig',
    summary: 'Von den Champs-Élysées zur Avenue Foch, 2027 auf weitgehend neuer Strecke.',
    points: [
      'Zum 50. Jubiläum sind 23 km neu: vier Seine-Querungen und das linke Ufer, dafür kein Bois de Vincennes.',
      'Angekündigt sind 246 Höhenmeter bergauf, 2026 waren es 257.',
      'Nach der Hälfte geht es am Jardin du Luxembourg hinauf nach Denfert-Rochereau, später am Trocadéro.',
      'Die letzten Kilometer führen durch den Bois de Boulogne.',
    ],
    notice: 'Das Profil zeigt die alte Strecke von 2026. Der endgültige Verlauf 2027 ist noch nicht veröffentlicht.',
    sources: [
      source('Finishers', 'https://www.finishers.com/en/articles/what-is-the-route-of-the-paris-marathon-2027'),
      source('Marathons.com', 'https://www.marathons.com/en/marathon/asics-paris-marathon-2027-unveils-a-new-course-from-the-champs-elysees-to-avenue-foch_3208'),
    ],
  },
  'lissabon-halbmarathon': {
    terrain: 'flach',
    summary: 'Start auf der Brücke des 25. April, danach flach am Tejo entlang.',
    points: [
      'Von der Brücke geht es hinunter in die Stadt, ab etwa km 6 am Wasser entlang.',
      'Wendepunkt in Cruz Quebrada, Ziel vor dem Hieronymus-Kloster in Belém.',
      'Zum Start kommt man nur mit öffentlichen Verkehrsmitteln.',
    ],
    sources: [index('lisbon-half-marathon'), source('Finishers', 'https://www.finishers.com/en/event/semi-marathon-de-lisbonne')],
  },
  'cardiff-halbmarathon': {
    terrain: 'flach',
    summary: 'Laut Veranstalter überwiegend flach und schnell, mit einer Runde um die Bucht.',
    points: [
      'Vom Cardiff Castle am Principality Stadium vorbei zur Penarth Marina und über das Sperrwerk der Cardiff Bay.',
      'Im letzten Drittel eine Schleife um den Roath Park Lake, Ziel am Civic Centre.',
    ],
    sources: [source('Veranstalter', 'https://www.cardiffhalfmarathon.co.uk/event-info/route/')],
  },
  'london-marathon': {
    terrain: 'flach',
    summary: 'Zu Beginn deutlich bergab, danach weitgehend flach an der Themse.',
    points: [
      'Drei Startbereiche, die sich kurz vor Meile 3 in Woolwich treffen.',
      'Kurz vor der Tower Bridge steigt es leicht an. Dort ist es am lautesten.',
      'In Canary Wharf stören Hochhäuser und Unterführungen das GPS, zwischen den Häusern kann es windig werden.',
      'Ziel vor dem Buckingham Palace.',
    ],
    marks: [{ km: 20, label: 'Tower Bridge' }],
    sources: [source('Veranstalter', 'https://www.londonmarathonevents.co.uk/london-marathon/course')],
  },
  'newyork-marathon': {
    terrain: 'hügelig',
    summary: 'Fünf Stadtteile und fünf Brücken: anspruchsvoller, als das Profil aussieht.',
    points: [
      'Start auf der Verrazzano-Narrows Bridge. Auf der zweiten Meile geht es steil hinunter nach Brooklyn.',
      'Die Queensboro Bridge ab Meile 15 ist ein langer, stiller Anstieg.',
      'Ab Meile 23 zieht sich die Fifth Avenue bergauf bis in den Central Park.',
    ],
    notice: 'Seit 2026 ist ein kurzes Stück in der Bronx neu, das Profil zeigt 2025. Die Queensboro Bridge erscheint zu niedrig.',
    marks: [{ km: 38, label: 'Fifth Avenue' }],
    sources: [
      source('RunnersConnect', 'https://runnersconnect.net/race-guides/nyc-marathon-hill-calculator/'),
      source('NY1', 'https://ny1.com/nyc/all-boroughs/news/2026/09/22/nyc-marathon-route-to-change-in-bronx-in-2026'),
    ],
  },
  'chicago-marathon': {
    terrain: 'flach',
    summary: 'Sehr flach, durch 29 Stadtviertel mit Start und Ziel im Grant Park.',
    points: [
      'Auf den ersten Meilen dreimal über den Chicago River und durch die Hochhausschluchten des Loop.',
      'Die Belastung bleibt immer gleich, das ermüdet die Beine am Ende stärker als ein welliger Kurs.',
      'In den Meilen 22 und 23 wird es einsam, und Schatten fehlt.',
    ],
    sources: [
      source('RunnersConnect', 'https://runnersconnect.net/chicago-marathon-course-guide/'),
      source('RunnersConnect, Tempoplan', 'https://runnersconnect.net/race-guides/chicago-marathon-pace-calculator/'),
    ],
  },
  'boston-marathon': {
    terrain: 'hügelig',
    summary: 'Von Hopkinton in die Stadt: unterm Strich bergab, aber ständig wellig.',
    points: [
      'Der steile Beginn verleitet zu hohem Tempo und kostet die Oberschenkel.',
      'Ab etwa km 26 folgen die Newton Hills. Der letzte ist der Heartbreak Hill bei Meile 20.',
      'Danach geht es wieder steil bergab, kurz vor dem Ziel wartet noch eine kleine Steigung.',
      'Wegen Gefälle und Punkt-zu-Punkt-Kurs zählt die Strecke nicht für Weltrekorde.',
    ],
    marks: [{ km: 33.5, label: 'Heartbreak Hill' }],
    sources: [
      source('Outside Run', 'https://run.outsideonline.com/road/road-racing/boston-marathon-course-analysis/?scope=anon'),
      source('RunReady', 'https://runready.substack.com/p/the-2025-boston-marathon-course-guide-571'),
    ],
  },
  'tokio-marathon': {
    terrain: 'flach',
    summary: 'Zu Beginn spürbar bergab aus Shinjuku, danach weitgehend flach.',
    points: [
      'Start am Rathaus der Präfektur Tokio in Shinjuku, Ziel nahe dem Bahnhof Tokio.',
      'Mehrere Wendepunktstrecken führen durch die Stadtteile, unter anderem durch Asakusa.',
      'Brücken über den Sumida bringen kurze Rampen, die im Profil kaum zu sehen sind.',
    ],
    sources: [
      source('Veranstalter', 'https://www.marathon.tokyo/en/about/course/'),
      source('RunReady', 'https://runready.substack.com/p/the-2025-tokyo-marathon-course-guide'),
    ],
  },
  'sydney-marathon': {
    terrain: 'hügelig',
    summary: 'Ständig bergauf oder bergab, mit der Harbour Bridge gleich zu Beginn.',
    points: [
      'Laut Veranstalter 313 Höhenmeter bergauf.',
      'Start auf der Miller Street in North Sydney. Die Harbour Bridge folgt in den ersten 4 km.',
      'Keine Steigung ist besonders steil. Der letzte Hügel im Botanischen Garten kommt aber spät.',
      'Ziel am Opernhaus.',
    ],
    marks: [{ km: 3.5, label: 'Harbour Bridge' }],
    sources: [
      source('Veranstalter', 'https://www.tcssydneymarathon.com/marathon'),
      source('The Running Channel', 'https://therunningchannel.com/sydney-marathon-course-how-to-train/'),
    ],
  },
  'kapstadt-marathon': {
    terrain: 'wellig',
    summary: 'Schnelle Runde ab Green Point mit vielen kleinen Anstiegen und einem längeren nach km 30.',
    points: [
      'Hinaus über Woodstock nach Newlands, Claremont und Rondebosch, zurück durch die Innenstadt.',
      'Der Hauptanstieg liegt bei km 31 bis 32 Richtung Tafelberg.',
      'Auf der offenen Uferstraße bei Sea Point kann der Wind stark bremsen.',
      'Insgesamt rund 215 Höhenmeter bergauf.',
    ],
    marks: [{ km: 31.5, label: 'Hauptanstieg' }],
    notice: 'Das Profil zeigt die Strecke 2025, die Beschreibung folgt der Streckenkarte 2027.',
    sources: [source('Rundida', 'https://rundida.com/marathon/cape-town/')],
  },
}
