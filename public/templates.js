/* The Department's International Visitor Survey questionnaire, plus sample data for demos. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./core.js'));
  else root.Templates = make(root.Core);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22);
  const opts = s => s.split('|').map(l => ({ id: slug(l), label: l }));
  const Q = (id, type, title, o = {}) => ({ id, type, title, help: '', required: false, section: '', ...o, ...(o.options ? { options: opts(o.options) } : {}) });

  const visitor = () => ({
    title: 'International Visitor Survey 2025',
    intro: 'Dear Traveller, greetings from Kerala.\n\nThe Department of Tourism, Government of Kerala is carrying out this survey to learn your views, which will help us add value to our products. Please spare some time to answer these questions.',
    thanks: 'Thank you for taking your time to complete this questionnaire. We hope your trip was, or will be, an enjoyable one.',
    closes: null,
    points: ['Cochin International Airport', 'Trivandrum International Airport', 'Fort Kochi', 'Munnar', 'Kovalam'].map(l => ({ id: slug(l), label: l })),
    questions: [
      Q('q1', 'single', 'Have you been to Kerala before?', { section: 'Your trip', required: true, options: 'Yes|No' }),
      Q('q1a', 'number', 'How many times have you been to Kerala?', { unit: 'times', min: 1, max: 100, showIf: { q: 'q1', o: 'yes' } }),
      Q('q2', 'single', 'How did you first come to know about Kerala?', { required: true, other: true, options: 'Tour/Travel Agents|Advertisements|Online Articles/Features|Friends/Relatives|Magazine/Book Features|Social Media|TV Travel Programmes' }),
      Q('q3', 'multi', 'Why did you select Kerala for your holiday?', { required: true, other: true, help: 'Choose all that apply.', options: 'Regular to Kerala|Value for Money|India Package|Nature & Greenery|Sun and Sea|People & Culture|Yoga & Ayurveda|Family Destination|Peaceful & Relaxing|History & Heritage|Climate' }),
      Q('q4', 'single', 'How did you arrange your trip to Kerala?', { other: true, options: 'Tour Operator|Directly with the hotels|Your Company’s Travel Dept.|Friends/Relatives|Online Booking' }),
      Q('q5a', 'number', 'How long is your total holiday?', { unit: 'days', min: 1, max: 365 }),
      Q('q5b', 'number', 'How many days are you in Kerala?', { unit: 'days', min: 1, max: 365 }),
      Q('q6', 'multi', 'Which other Indian states are you visiting, or have you visited, in this trip?', { none: true, other: true, options: 'Goa|Karnataka|Uttar Pradesh|Tamil Nadu|Maharashtra|Delhi|Rajasthan' }),
      Q('q7', 'single', 'Whom are you in Kerala with?', { other: true, options: 'Tour Group|Companion/Spouse|Family|Friends|Alone' }),
      Q('q8', 'rank', 'Please rank Kerala’s attractions as per your preference or interest to visit', { section: 'Attractions and destinations', other: true, help: 'Tap in order: your first tap is number 1.', options: 'Ayurveda|Beaches|Wildlife sanctuaries|Backwaters|Hill stations|History|Spirituality|Culture|Plantations|Cuisine|Soft adventure' }),
      Q('q9', 'rank', 'Please rank the destinations in Kerala as per your preference', { other: true, help: 'Tap in order: your first tap is number 1.', options: 'Kovalam|Alappuzha|Thekkady|Munnar|Kumarakom|Fort Cochin|Wayanad|Varkala|Bekal|Marari' }),
      Q('q10', 'single', 'Having spent a few days here, would you say your visit to Kerala has been', { section: 'Your impressions', required: true, options: 'Beyond your expectation|Just as expected|Not up to expectation' }),
      Q('q11', 'single', 'Do you think Kerala is', { options: 'Expensive|Value for money|Cheap' }),
      Q('q12', 'single', 'How would you describe Kerala in one word?', { other: true, options: 'Safe|Rejuvenating|Peaceful|Heaven|Enlightening|Green|Enchanting|Relaxing|Beautiful|Home' }),
      Q('q13', 'multi', 'What did you like most about Kerala?', { other: true, options: 'Climate|Nature|Culture|People|Cuisine|Spirituality|Resorts/Hotels' }),
      Q('q14', 'text', 'Any other suggestions?'),
      Q('p1', 'text', 'Name', { section: 'Personal details', short: true, pii: true }),
      Q('p2', 'single', 'Sex', { options: 'Male|Female' }),
      Q('p3', 'number', 'Age', { unit: 'years', min: 1, max: 120 }),
      Q('p4', 'text', 'Nationality', { short: true, required: true }),
      Q('p5', 'text', 'City', { short: true }),
      Q('p6', 'text', 'Occupation', { short: true }),
      Q('p7', 'text', 'Email', { short: true, pii: true }),
      Q('p8', 'text', 'Flight No.', { short: true }),
      Q('p9', 'text', 'Onward destination', { short: true })
    ]
  });

  const blank = () => ({ title: '', intro: '', thanks: 'Thank you for taking part.', closes: null, points: [], questions: [] });

  /* ---------- sample data ---------- */
  function sample() {
    let seed = 20250;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const W = w => { let s = w.reduce((a, b) => a + b, 0) * rnd(); return w.findIndex(x => (s -= x) < 0); };
    const from = (list, w) => list[W(w ? w.slice(0, list.length) : list.map(() => 1))];
    const chance = p => rnd() < p;
    const some = (q, p) => q.options.filter((o, i) => chance(p[i])).map(o => o.id);
    const order = (q, w, n) => q.options.map((o, i) => ({ id: o.id, k: Math.pow(rnd(), 1 / w[i]) })).sort((a, b) => b.k - a.k).slice(0, n).map(o => o.id);
    const now = Date.now(), D = Core.DAY, surveys = [], responses = [];
    const add = (id, def, status, updated, extra) => { const s = { ...Core.normalise(def), id, status, created: now - 95 * D, updated, ...extra }; surveys.push(s); return s; };
    function fill(s, n, span, end, answer, minutes) {
      for (let i = 0; i < n; i++) {
        const back = Math.pow(rnd(), 1.25) * span;
        let start = end - back * D;
        const hour = 9 + rnd() * 10; // staffed hours, Kerala time
        start = Date.parse(Core.dayOf(start) + 'T00:00:00+05:30') + hour * 36e5;
        if (start > now - 15 * 6e4) start -= D;
        const left = chance(.15), mins = minutes * (.6 + rnd() * rnd() * 1.9);
        responses.push({
          id: 'sample-' + s.id + '-' + i, sid: s.id, sample: true, start, place: s.points.length ? from(s.points, [9, 6, 5, 4, 3]).id : null, by: null,
          done: left ? null : Math.round(start + mins * 6e4), last: left ? s.questions[Math.min(s.questions.length - 1, Math.floor(Math.pow(rnd(), .8) * s.questions.length))].id : s.questions.at(-1).id,
          answers: left ? {} : Core.checkAnswers(s, answer(i)).clean
        });
      }
    }

    const ivs = add('visitor25', visitor(), 'active', now - 1 * D), q = id => ivs.questions.find(x => x.id === id);
    const nations = [['United Kingdom', ['London', 'Manchester', 'Leeds']], ['Germany', ['Berlin', 'Munich', 'Hamburg']], ['France', ['Paris', 'Lyon']], ['United States', ['New York', 'Chicago', 'Boston']], ['Russia', ['Moscow', 'Saint Petersburg']], ['Malaysia', ['Kuala Lumpur', 'Penang']], ['Australia', ['Sydney', 'Melbourne']], ['Oman', ['Muscat']], ['Italy', ['Milan', 'Rome']]];
    const comments = ['More rest stops with clean toilets on the road to Munnar would help.', 'The houseboat crew were wonderful. Please keep the canals free of plastic.', 'Better signs in English at bus stations.', 'We loved the food. A cooking class at more hotels would be great.', 'Airport taxi queue was slow, the rest was perfect.', 'More information about Ayurveda centres and which ones are certified.', 'Traffic between Kochi and Alappuzha took much longer than expected.', 'Please keep the beaches clean, there was plastic at one of them.', 'Card payment was not accepted in many small places.', 'Wonderful people. We felt safe everywhere.', 'More walking trails in the tea plantations, with maps.', 'Clean toilets at the viewpoints, please.', 'Longer opening hours for museums in Fort Kochi.', 'The Theyyam performance was the best part. Tell more visitors about the dates.', 'Trains are hard to book for foreign visitors.', 'Less plastic, more water refill points.', 'Nothing to add, we will come back.', 'Roads to Thekkady need better lighting and signs.'];
    fill(ivs, 742, 60, now, i => {
      const nat = W([20, 14, 11, 13, 7, 9, 8, 7, 5]), uk = nat === 0, gulf = nat === 7, de = nat === 1;
      const again = chance(gulf ? .55 : uk ? .42 : .27), stay = Math.max(2, Math.round(4 + rnd() * 9 + (de ? 4 : 0)));
      const know = from([...q('q2').options.map(o => o.id), 'other'], nat === 5 || gulf ? [18, 5, 12, 24, 3, 26, 4, 2] : [16, 6, 22, 21, 8, 19, 7, 2]);
      const age = Math.round(22 + rnd() * 30 + rnd() * 24), liked = some(q('q13'), [.34, .71, .46, .57, .52, .16, .28]);
      const say = from([...q('q12').options.map(o => o.id), 'other'], [6, 12, 21, 6, 4, 14, 8, 11, 17, 3, 2]);
      const why = some(q('q3'), [again ? .4 : 0, .3, .16, .72, .38, .47, de ? .58 : .3, .2, .55, .27, .24]);
      return {
        q1: { v: again ? 'yes' : 'no' }, q1a: again ? 1 + Math.floor(rnd() * rnd() * 7) : null,
        q2: { v: know, other: 'Cruise stop' }, q3: { v: why.length ? why : ['nature-greenery'] },
        q4: { v: from(q('q4').options.map(o => o.id), [29, 17, 4, 12, 38]) }, q5a: stay + Math.round(rnd() * 12), q5b: stay,
        q6: { v: chance(.31) ? ['none'] : some(q('q6'), [.31, .3, .16, .42, .22, .34, .27]) },
        q7: { v: from(q('q7').options.map(o => o.id), age > 55 ? [34, 40, 14, 7, 5] : [12, 36, 26, 16, 10]) },
        q8: { v: order(q('q8'), [de ? 6 : 3, 4, 3, 7, 6, 2, 1.4, 3, 2, 3, 1.4], 4 + Math.floor(rnd() * 5)) },
        q9: { v: order(q('q9'), [4, 6, 3.4, 7, 4, 5, 3, 3.4, 1.3, 1.6], 3 + Math.floor(rnd() * 5)) },
        q10: { v: from(q('q10').options.map(o => o.id), [47, 45, 8]) }, q11: { v: from(q('q11').options.map(o => o.id), nat === 5 ? [30, 58, 12] : [17, 66, 17]) },
        q12: { v: say, other: 'Magical' }, q13: { v: liked }, q14: chance(.34) ? from(comments) : '',
        p1: 'Sample visitor ' + (i + 1), p2: { v: chance(.51) ? 'female' : 'male' }, p3: age, p4: nations[nat][0], p5: from(nations[nat][1]),
        p6: from(['Teacher', 'Engineer', 'Retired', 'Nurse', 'Designer', 'Student', 'Business owner', 'Accountant'], [9, 12, age > 58 ? 60 : 0, 7, 6, age < 28 ? 24 : 0, 9, 7]),
        p7: chance(.6) ? `visitor${i + 1}@example.com` : '', p8: '', p9: from(['Home', 'Mumbai', 'Goa', 'Delhi', 'Dubai', 'Colombo'], [44, 14, 13, 12, 10, 7])
      };
    }, 6.5);

    const hb = add('houseboat', {
      title: 'Houseboat experience feedback', intro: 'Tell us about your houseboat stay. It takes about two minutes.', thanks: 'Thank you. Your feedback goes to the backwater tourism team.',
      points: ['Alappuzha jetty', 'Kumarakom jetty', 'Kollam jetty'].map(l => ({ id: slug(l), label: l })),
      questions: [
        Q('h1', 'single', 'How would you rate your houseboat stay?', { required: true, options: 'Excellent|Good|Fair|Poor' }),
        Q('h2', 'multi', 'What did you enjoy?', { other: true, options: 'Scenery|Food on board|Crew|Cabin|Quiet' }),
        Q('h3', 'number', 'How many nights did you stay?', { unit: 'nights', min: 1, max: 30 }),
        Q('h4', 'text', 'What should we improve?')]
    }, 'active', now - 4 * D, { closes: Core.dayOf(now + 12 * D) });
    fill(hb, 318, 45, now, () => ({ h1: { v: from(['excellent', 'good', 'fair', 'poor'], [48, 36, 12, 4]) }, h2: { v: some(hb.questions[1], [.82, .57, .61, .33, .49]) }, h3: from([1, 2, 3, 4], [62, 27, 8, 3]), h4: chance(.4) ? from(['Quieter generators at night, please.', 'The food was excellent, but the cabin was warm.', 'Less plastic in the canals.', 'Boarding at the jetty was confusing.', 'More vegetarian choices.', 'Air conditioning only ran at night.', 'Clearer prices before boarding.']) : '' }), 2.1);

    const fest = add('onam', {
      title: 'Onam week visitor feedback', intro: 'Were you in Kerala for Onam week? Tell us how it went.',
      questions: [
        Q('o1', 'single', 'Which event did you enjoy most?', { required: true, other: true, options: 'Boat race|Pookalam displays|Onam sadya|Cultural procession|Evening concerts' }),
        Q('o2', 'single', 'Would you come again for Onam?', { options: 'Yes|Maybe|No' }),
        Q('o3', 'text', 'Anything we should do differently?')]
    }, 'closed', now - 58 * D);
    fill(fest, 226, 20, now - 60 * D, () => ({ o1: { v: from(['boat-race', 'pookalam-displays', 'onam-sadya', 'cultural-procession', 'evening-concerts'], [34, 14, 27, 16, 9]) }, o2: { v: from(['yes', 'maybe', 'no'], [68, 25, 7]) }, o3: chance(.3) ? from(['More shade in the viewing area.', 'Publish the schedule earlier.', 'More drinking water points.']) : '' }), 1.4);

    add('ayurveda', {
      title: 'Ayurveda centre guest survey', intro: 'Help us improve Ayurveda and wellness stays in Kerala.',
      questions: [
        Q('a1', 'single', 'What brought you to an Ayurveda centre?', { options: 'Relaxation|Treatment|Curiosity|Recommendation' }),
        Q('a2', 'multi', 'Which services did you use?', { other: true, options: 'Massage|Yoga|Diet plan|Consultation' }),
        Q('a3', 'text', 'Tell us about your experience')]
    }, 'draft', now - 2 * D);
    return { surveys, responses };
  }
  return { visitor, blank, sample };
});
