/* Event Sky wish ideas: window.ES_IDEAS (event-ideas.js). Reasons and wishes a guest can tap into the wish box, by
 * occasion (the event templates of event-sky.js). The guest page opens on the event's own occasion and lets a guest
 * look through every other category too. Every line fits the 80-character wish. Written for Light Up the Skies.
 */
(() => {
  'use strict';
  const LOVE = [
    'You are beautiful, inside and out.', 'You were born to shine, and you make me shine too.', 'You are the light I always find my way home to.',
    'My favourite place in the world is next to you.', 'You make my heart feel brave.', 'Every love song finally makes sense because of you.',
    'You are my today and all of my tomorrows.', 'I fall for you a little more every single day.', 'Your smile is my favourite sunrise.',
    'You turn ordinary moments into magic.', 'With you, home is a person, not a place.', 'You are the answer to every prayer I whispered.',
    'I love the way you believe in me.', 'You make the world softer and brighter.', 'You are my best friend and my greatest love.',
    'Your laugh is my favourite sound.', 'I choose you, today and every day after.', 'You were worth every mile and every wait.',
    'You are my calm in every storm.', 'My heart knew you before I said a word.', 'You make me want to be the best version of me.',
    'Every star in the sky is jealous of your sparkle.', 'You hold my heart so gently.', 'Life with you is my favourite adventure.',
    'You are the reason I believe in forever.', 'You make my bad days good and my good days golden.', 'I could look at you for a lifetime and still want more.',
    'You are kind in a way that changes everything.', 'With you, I am never afraid of tomorrow.', 'You light up every room, and my whole life.',
    'You are my favourite hello and my hardest goodbye.', 'I love who I am when I am with you.', 'You make love look easy and beautiful.',
    'You are strong, brave and born to win.', 'You are my sunshine on the cloudiest days.', 'Your hand fits in mine like it was made for it.',
    'You are my happily ever after, starting now.', 'Thank you for loving me exactly as I am.', 'With you, every day feels like a festival.',
    'You are the most beautiful chapter of my story.', 'I still get butterflies when you walk in.', 'You are my peace, my joy, my everything.',
    'Every dream I have has you in it.', 'You are my forever kind of love.', 'I want to grow old laughing with you.',
    'You are a gift I will treasure all my life.', 'My heart says your name with every beat.', 'You are my person, now and always.',
    'Together is my favourite place to be.', "Say yes, and let's light up the sky together.",
  ];
  const IDEAS = {
    fathersday: [
      'You taught me to ride, to fall and to get back up.', 'Your quiet strength holds our whole family together.',
      'You never said much, but you always showed up.', 'Every good habit I have, I learned watching you.',
      'You worked hard so I could dream big. Thank you, Appa.', 'Your hand on my shoulder still makes me feel safe.',
      'You are my first hero and my forever hero.', 'You made sacrifices you never once talked about.',
      'Your laugh at your own jokes is my favourite sound.', 'You believed in me before I believed in myself.',
      'You taught me honesty by living it every day.', 'I hope I grow up to be half the man you are.',
      'You fixed everything, from broken toys to broken hearts.', 'Your advice still rings in my head when it matters.',
      'Thank you for every early morning and every late night.',
    ],
    mothersday: [
      'Your love is the first home I ever knew.', 'You make every house feel like home.', 'Your hugs still fix almost everything.',
      'You gave up so much and never asked for anything back.', 'Every prayer you said for me came true in its way.',
      'Your food tastes like love, every single time.', 'You are the strongest woman I know.', 'You taught me kindness by being kind.',
      'Thank you for waiting up for me every night.', 'Everything good in me started with you, Amma.', 'You are my first friend and my forever friend.',
      'Your smile makes the hardest day easy.',
    ],
    birthday: [
      'Happy birthday! May this year be your brightest yet.', 'Another year of you is a gift to all of us.', 'May your sky be full of light today.',
      'You make every year better than the last.', 'Wishing you laughter, cake and big dreams.', 'Here’s to you, the best part of our days.',
      'May all your wishes light up the sky tonight.', 'You deserve the whole sky of fireworks today.', 'Stay wonderful, stay you. Happy birthday!',
      'A year older, a year more amazing.',
    ],
    anniversary: LOVE, proposal: LOVE, valentine: LOVE, wedding: [
      'May your love grow brighter every year.', 'Two hearts, one beautiful journey. Congratulations!', 'Wishing you a lifetime of laughter together.',
      'May every day feel like your wedding day.', 'Your love story is our favourite story.', 'Shubh Vivah! May your home be full of joy.',
      'Here’s to love, laughter and happily ever after.', 'May you always find your way back to each other.', 'You two make love look easy.',
      'Blessings to the most beautiful couple.',
    ],
    graduation: [
      'You did it! The whole sky is proud of you.', 'This is only the beginning of something great.', 'All those late nights were worth it.',
      'The world is lucky to have you in it.', 'Dream big. You have already proved you can.', 'Your hard work lit this day up.',
      'Go change the world, one step at a time.', 'So proud of how far you’ve come.',
    ],
    getwell: [
      'Get well soon. We are all praying for you.', 'Sending you strength and a sky full of light.', 'Rest well, the world needs your smile back.',
      'You are stronger than you know. Get well soon.', 'Every day a little better. We are with you.', 'Missing your laugh. Come back soon.',
      'Healing hugs from all of us.', 'One step at a time. You’ve got this.',
    ],
    thanks: [
      'Thank you for always being there.', 'You made a hard time so much easier.', 'Your kindness meant more than you know.',
      'Thank you for believing in me.', 'I couldn’t have done it without you.', 'Grateful for you, today and always.',
      'Thank you for every little thing you do.', 'You are a blessing in my life.',
    ],
    sorry: [
      'I’m sorry. You matter more than being right.', 'I miss us. Can we start again?', 'I was wrong, and I’m truly sorry.',
      'I never want to hurt you again.', 'You deserve better from me, and I will do better.', 'Forgive me? The sky is brighter with you.',
    ],
    missyou: [
      'Missing you more than words can say.', 'The sky looks emptier without you here.', 'Counting the days till I see you again.',
      'Every firework tonight is for you, wherever you are.', 'Distance means nothing when you mean everything.', 'Wish you were here tonight.',
    ],
    justbecause: [
      'No reason. Just because you are wonderful.', 'Thinking of you and smiling.', 'You make ordinary days feel special.',
      'Just a little light to say you matter.', 'You deserve a sky full of fireworks.', 'The world is better with you in it.',
    ],
    christmas: [
      'Merry Christmas! May your home be full of light.', 'Wishing you peace, joy and love this Christmas.', 'May the star of Bethlehem guide your way.',
      'Thank you for being the gift I treasure most.', 'Warm hugs and merry wishes to you all.', 'May this Christmas bring you hope and happiness.',
      'Jingle all the way into a joyful new year!', 'Peace on earth and love in your heart.',
    ],
    newyear: [
      'Happy New Year! May every day of it shine.', 'Here’s to new dreams and old friends.', 'May this year be your brightest one yet.',
      'Cheers to 365 new chances to sparkle.', 'Wishing you health, love and a year of wins.', 'Let’s light up the new year together!',
      'New year, same amazing you.', 'May all your midnight wishes come true.',
    ],
    diwali: [
      'Happy Diwali! May light win in your life always.', 'May Lakshmi bless your home with joy and plenty.', 'Shubh Deepavali to you and your family.',
      'May every diya bring you a new happiness.', 'Light, love and laddoos to you this Diwali!', 'May your life sparkle like a thousand fireworks.',
      'Wishing you peace, prosperity and endless light.', 'Let’s light up the sky together this Diwali.',
    ],
    party: [
      'Let’s light up the night!', 'Best party ever, because you’re here.', 'Cheers to good friends and great memories.',
      'Tonight we celebrate, tomorrow we remember.', 'Dance like the sky is watching!', 'Here’s to us and many more nights like this.',
    ],
    corporate: [
      'Proud to be part of this amazing team.', 'Here’s to many more wins together.', 'Thank you for a brilliant year, team!',
      'Great things are never done by one person.', 'Cheers to the people who make work fun.', 'To the next big milestone!',
    ],
  };
  window.ES_IDEAS = Object.freeze({ IDEAS, LOVE, ORDER: ['fathersday', 'mothersday', 'birthday', 'anniversary', 'proposal', 'valentine', 'wedding', 'graduation', 'getwell', 'thanks', 'sorry', 'missyou', 'justbecause', 'christmas', 'newyear', 'diwali', 'party', 'corporate'] });
})();
