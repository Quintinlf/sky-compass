/* Eight short lessons. Each step is words, and may ask you to find something: check(app) -> true when found.
   Tasks are judged by where the centre of the view points, so they work with the phone or by dragging. */
(function (root) {
"use strict";
const E = root.SkyEphemeris, C = root.SkyCore, A = root.Astro;
const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const compass = (az) => POINTS[Math.round(az / 45) % 8];
const fists = (alt) => { const n = Math.round(alt / 5) / 2; return `${n} fist${n === 1 ? "" : "s"}`; };
const point = (kind, lon, lat) => (F) => E.apply(A.toHorizon(kind, F), E.unit(lon, lat));
const south = (F) => F.place.lat < 0;

/* The planets and Moon worth finding right now, highest first. Never the Sun. */
const wanderers = (app) => app.bodies().filter(o => ["Moon", "Venus", "Mars", "Jupiter", "Saturn", "Mercury"].includes(o.name))
  .map(o => ({ o, ...C.altAz(app.vec(o)) })).sort((a, b) => b.alt - a.alt);
const brightest = (app) => app.brightUp()[0];
const ZODIAC_STARS = ["Regulus", "Spica", "Antares", "Aldebaran"];
const nearestSquare = (app) => ZODIAC_STARS.map(n => app.find(n)).map(o => ({ o, gap: Math.abs(C.wrap180(app.lon(o) - app.sunLon())) })).sort((a, b) => Math.abs(a.gap - 90) - Math.abs(b.gap - 90))[0];

const LESSONS = [
  { title: "Which way, how high", sub: "Your own coordinates", grid: "horizon", steps: [
    { h: "You are the centre", p: () => `<p>The simplest sky address needs two numbers, and both start from you.</p><p><b>Azimuth</b> is which way you face: north is 0°, then clockwise through east (90°), south (180°) and west (270°).</p><p><b>Altitude</b> is how high you look: 0° at the horizon, 90° straight up.</p>` },
    { h: "Your fist is a ruler", p: () => `<p>Hold your fist out at arm's length. It covers about <b>10°</b> of sky, whatever your size, because longer arms come with bigger fists.</p><p>Stack fists up from the horizon to measure how high something is.</p>` },
    { h: "Find it by numbers", task: true, begin: (app, m) => { m.o = brightest(app); }, p: (app, m) => { if (!m.o) return `<p>Nothing bright is up right now. Open <b>Time</b>, choose 10 pm, and come back.</p>`; const a = C.altAz(app.vec(m.o)); return `<p>Face <b>${compass(a.az)}</b> (${Math.round(a.az)}°), then lift to <b>${Math.round(a.alt)}°</b>, about ${fists(a.alt)}.</p><p>What is there?</p>`; },
      check: (app, m) => m.o && app.off(app.vec(m.o)) < 5, done: (app, m) => `<p>That's <b>${m.o.name === "Moon" ? "the Moon" : app.esc(m.o.name)}</b>. The catch: these numbers are only true here and now. In an hour the sky will have turned, and a friend far away reads different ones already.</p>` } ] },
  { title: "The sky turns", sub: "Earth's spin, and your latitude", grid: "equatorial", steps: [
    { h: "It's us, not the sky", p: () => `<p>Earth spins once a day, so the whole sky seems to wheel round one point: where Earth's axis meets the sky.</p><p>That turns the sky about <b>15° an hour</b>, a fist and a half.</p>`, act: ["Watch it turn", (app) => app.play()] },
    { h: "One point holds still", task: true, begin: (app) => app.stop(), p: (app) => south(app.F()) ? `<p>From here the still point is the <b>south celestial pole</b>. No bright star marks it. Face south and find where the grid lines meet.</p>` : `<p>In the north, <b>Polaris</b> sits within a degree of that point. It isn't very bright. It's just in the right place.</p><p>Face north and put it in the cross.</p>`,
      target: (app) => point("equatorial", 0, south(app.F()) ? -90 : 90)(app.F()), check: (app) => app.off(point("equatorial", 0, south(app.F()) ? -90 : 90)(app.F())) < 4,
      done: (app) => `<p>It stands <b>${Math.abs(app.F().place.lat).toFixed(0)}°</b> up. That is also <b>your latitude</b>. Walk toward the pole and it climbs; at the equator it lies on the horizon. Sailors steered by this.</p>` } ] },
  { title: "Star time", sub: "Right ascension and declination", grid: "equatorial", steps: [
    { h: "Earth's grid, thrown on the sky", p: () => `<p>Blow Earth's latitude lines up onto the sky and you get <b>declination</b>: 0° above the equator, +90° above the North Pole.</p><p>Earth's longitude lines become <b>right ascension</b>, counted in hours, because the sky turns through 24 of them in a day.</p><p>These numbers stay with the star. Every star chart uses them.</p>` },
    { h: "Where does zero start?", p: () => `<p>Latitude has a natural zero, the equator. Longitude needs a choice. On Earth it's Greenwich.</p><p>In the sky it's <b>0h</b>: the place the Sun crosses the equator each March. You know it as <b>0° Aries</b>.</p>` },
    { h: "Read the star clock", task: true, p: (app) => `<p>The line running from the pole over your head is your <b>meridian</b>. Things are highest as they cross it.</p><p>Face due <b>${south(app.F()) ? "north" : "south"}</b>, up to where the thick equator line crosses, and read the hours at the bottom of the screen.</p>`,
      target: (app) => E.unit(south(app.F()) ? 0 : 180, 90 - Math.abs(app.F().place.lat)), check: (app) => app.off(E.unit(south(app.F()) ? 0 : 180, 90 - Math.abs(app.F().place.lat))) < 5,
      done: (app) => { const t = E.norm360(E.gmst(app.F().jd) + app.F().place.lon) / 15; return `<p>Those hours are your <b>star time</b>: ${Math.floor(t)}h ${String(Math.floor(t % 1 * 60)).padStart(2, "0")}m. It's what a chart program works out first, because it fixes the Ascendant and Midheaven.</p>`; } } ] },
  { title: "The Sun's road", sub: "The ecliptic", grid: "tropical", steps: [
    { h: "A flat solar system, seen from inside", p: () => `<p>Earth goes round the Sun in a flat plane. From here that plane looks like a line across the sky, the <b>ecliptic</b>, and the Sun walks along it, about 1° a day.</p><p>The other planets orbit in nearly the same plane, so they keep to the same road.</p>` },
    { h: "Tilted 23.4°", p: () => `<p>Earth's axis leans, so this road is tilted against the equator. They cross at just two points.</p><p>That tilt gives you the seasons. Those two crossings give you the tropical zodiac.</p>` },
    { h: "Trace it with two lights", task: true, begin: (app, m) => { m.two = wanderers(app).slice(0, 2).map(r => r.o); m.got = {}; }, p: (app, m) => `<p>Visit both, and watch the thick gold line run through or close by them.</p><ul>${m.two.map(o => `<li>${m.got[o.name] ? "✓ " : ""}<b>${o.name}</b>${C.altAz(app.vec(o)).alt < 0 ? ", below the horizon: point down through the ground" : ""}</li>`).join("")}</ul>`,
      target: (app, m) => { const o = m.two.find(q => !m.got[q.name]); return o && app.vec(o); }, check: (app, m) => { for (const o of m.two) if (!m.got[o.name] && app.off(app.vec(o)) < 5) { m.got[o.name] = 1; app.refreshLesson(); } return m.two.every(o => m.got[o.name]); },
      done: () => `<p>You just drew the plane of the solar system with your arm. <b>Zodiac longitude</b> is distance along that line; <b>latitude</b> is how far something strays off it.</p>` } ] },
  { title: "The tropical zodiac", sub: "Why Aries starts there", grid: "tropical", steps: [
    { h: "No stars required", p: () => `<p>0° Aries is not a star. It is where the Sun stands when it crosses Earth's equator going north, at the March equinox.</p><p>It is pure geometry: Earth's <b>spin</b> meeting Earth's <b>orbit</b>.</p>` },
    { h: "Four corners", p: () => `<p>The crossings are the equinoxes, <b>0° Aries</b> and <b>0° Libra</b>. Halfway between are the turning points, <b>0° Cancer</b> and <b>0° Capricorn</b>, where the Sun stands furthest north and south.</p><p>"Tropical" comes from the Greek <i>tropē</i>, a turning. Cut each quarter in three and you have twelve signs of exactly 30°.</p>` },
    { h: "Go to 0° Aries", task: true, p: (app) => { const a = C.altAz(point("tropical", 0, 0)(app.F())); return `<p>Put the start of the zodiac in the cross. ${a.alt < 0 ? "It's <b>below the horizon</b> right now, so point the phone down through the ground. That's allowed." : "It's up right now."}</p>`; },
      target: (app) => point("tropical", 0, 0)(app.F()), check: (app) => app.off(point("tropical", 0, 0)(app.F())) < 4,
      done: (app) => `<p>Switch between <b>Equator</b> and <b>Tropical</b> now: both read zero here. The Sun is at <b>${C.zodiac(app.sunLon())}</b> today, ${Math.round(E.norm360(app.sunLon()))}° along from this spot.</p>` } ] },
  { title: "Two zodiacs", sub: "Tropical and sidereal", grid: "tropical", both: true, steps: [
    { h: "Earth wobbles", p: () => `<p>Earth's axis slowly swings like a tilting top, once in about 26,000 years. So the equinox slides backward against the stars, about <b>1° every 72 years</b>.</p>` },
    { h: "Two honest choices", p: (app) => `<p><b style="color:#f2cf7a">Tropical</b> stays with the equinox and lets the stars drift. <b style="color:#d9a0e8">Sidereal</b> stays with the stars and lets the seasons drift.</p><p>They are <b>${A.ayanamsa(app.F().jd).toFixed(1)}°</b> apart now, by the Lahiri measure. Other sidereal schools put it a degree or so differently.</p>` },
    { h: "Slide back until they agree", task: true, slider: true, begin: (app) => app.aim(point("tropical", app.sunLon() + 90, 0)(app.F())), p: () => `<p>Move the year. The stars here are held still, so you can watch the gold signs move over them. Find the year when gold and violet line up.</p>`,
      check: (app) => Math.abs(app.year() - 285) <= 25, done: (app) => `<p>Around <b>285 CE</b> by Lahiri. Hellenistic astrologers worked within a few centuries of that, so their sign and the stars behind it nearly matched.</p>` } ], end: (app) => app.setYear(null) },
  { title: "Depth", sub: "Constellations aren't flat", grid: "none", steps: [
    { h: "You see direction, not distance", p: () => `<p>Every coordinate so far says <b>which way</b>. None says <b>how far</b>. The sky looks like a dome because your eyes can't tell.</p>` },
    { h: "Walk round Orion", task: true, p: () => `<p>Open Orion and drag the slider to leave Earth and look from the side.</p>`, act: ["Open Orion from the side", (app) => app.openSide("Ori")], check: (app) => app.sideTurn() >= 80,
      done: () => `<p>Betelgeuse and Rigel are neighbours only from here. The hunter is a shape made by <b>where Earth is</b>. Someone living near Rigel has no Orion.</p>` } ] },
  { title: "Light and the square", sub: "What the starlight carries", grid: "tropical", steps: [
    { h: "Colour is temperature", p: () => `<p>Hot things glow blue-white, cooler things orange. So a star's colour tells you its surface temperature: Rigel is about twice as hot as the Sun, Betelgeuse a little over half.</p><p>And the light is old. Tap any star and open <b>Us &amp; it</b> to see when it left.</p>` },
    { h: "Earth's motion is written in it", p: () => `<p>We ride round the Sun at about <b>30 km/s</b>. Moving toward a star squeezes its light a little bluer; moving away stretches it redder.</p><p>Earth moves at a <b>right angle</b> to the Sun. So for a star on the ecliptic, we head straight at it, or straight away, when it is <b>90° from the Sun</b>.</p>` },
    { h: "Find the star nearest a square", task: true, begin: (app, m) => { m.s = nearestSquare(app); app.markSun(true); }, p: (app, m) => `<p>Four bright stars lie near the ecliptic: ${ZODIAC_STARS.join(", ")}.</p><p>The Sun is at <b>${C.zodiac(app.sunLon())}</b>. Which of them is closest to 90° from it? Point at that one.</p><ul>${ZODIAC_STARS.map(n => `<li>${n}: ${C.zodiac(app.lon(app.find(n)))}</li>`).join("")}</ul>`,
      check: (app, m) => app.off(app.vec(m.s.o)) < 5, done: (app, m) => { const k = A.earthToward(app.F().jd, A.eclJ2000(m.s.o.ra, m.s.o.dec)); return `<p><b>${m.s.o.name}</b>, ${Math.round(m.s.gap)}° from the Sun. We are moving ${Math.abs(k).toFixed(0)} km/s ${k > 0 ? "toward" : "away from"} it right now.</p><p>At a conjunction or opposition that drops to nothing. The square is a real right angle between us, the Sun and the star. That's physics, and it doesn't show what a square means in a chart. But the geometry you work with is really there.</p>`; } } ] },
];
root.SkyLessons = { LESSONS, compass, fists };
})(self);
