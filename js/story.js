/* =============================================================
   Loup Garou — histoires du narrateur
   Une phrase est choisie à chaque nuit, aube, débat et vote ; elle
   change d'une fois à l'autre (même phrase sur tous les téléphones).
   Ordre de priorité : textes personnels, histoire, variantes traduites.
   Les cinq histoires complètes existent en français et en anglais.
   ============================================================= */
(function () {
  "use strict";
  // Âge minimal conseillé : 0 = petits, 1 = ados
  const LEVEL = { classic: 0, colo: 0, school: 0, space: 0, castle: 1, boat: 1 };
  const S = {
    fr: {
      colo: {
        intro: ["Bienvenue à la colo ! Ce soir, autour du feu, on raconte qu'un loup s'est glissé parmi les campeurs. Regardez vos cartes en secret."],
        sleep: ["L'animateur éteint la dernière lampe. Au fond des tentes, chacun ferme les yeux.", "Le feu de camp n'est plus qu'une braise rouge. Dans les duvets, on ferme les yeux.", "Une branche craque derrière les douches. Vite, dans les tentes, et les yeux fermés !", "La lune se reflète sur le lac. Le camp s'endort, bercé par les grenouilles."],
        wake: ["La cloche du petit déjeuner sonne : tout le camp se réveille !", "Ça sent le chocolat chaud. Les tentes s'ouvrent une à une.", "Le soleil sèche la rosée sur les toiles. Debout, les campeurs !", "Un animateur fait l'appel devant le grand chêne."],
        calm: ["Tout le monde est là, même les chaussettes perdues !", "L'appel est complet : la nuit a été tranquille."],
        discuss: ["Conseil autour des bols de céréales : qui a quitté sa tente cette nuit ?", "On a trouvé des traces près du lac. À qui sont-elles ?", "Les moniteurs veulent savoir : qui n'était pas dans son duvet ?"],
        vote: ["Le conseil de camp doit choisir. Montrez du doigt votre suspect !", "Le sifflet retentit : c'est l'heure de voter."],
        village: ["Le camp est sauvé ! Ce soir, veillée, guimauves et chansons."], wolves: ["Les loups ont pris la colo ! Ce sont eux qui mangeront toutes les guimauves."]
      },
      castle: {
        intro: ["Un orage vous a menés au château de Sombreval. Le comte vous offre l'hospitalité, mais l'un des invités n'est pas humain. Découvrez qui vous êtes."],
        sleep: ["Les chandelles s'éteignent l'une après l'autre. Le château ferme les yeux.", "Le vent hurle dans la grande cheminée. Chacun verrouille sa chambre et s'endort.", "Au douzième coup de l'horloge, les portraits semblent vous suivre du regard. Dormez.", "Une armure grince au bout du couloir. Les invités ferment les yeux."],
        wake: ["Une servante tire les lourds rideaux : le jour entre au château.", "Le pont-levis s'abaisse dans la brume du matin.", "Les corbeaux quittent la tour. Le château s'éveille.", "Dans la salle à manger, on compte les couverts."],
        calm: ["Toutes les chaises sont occupées. La nuit a épargné le château.", "Rien que des toiles d'araignée : personne ne manque."],
        discuss: ["Le comte réunit ses invités dans la bibliothèque. L'un de vous ment.", "On a trouvé des griffures sur la porte de la crypte. Qui peut l'expliquer ?", "Un passage secret est ouvert derrière la tapisserie. Qui l'a emprunté ?"],
        vote: ["Le tribunal du château se réunit. Désignez le coupable !", "Le comte lève sa coupe : il est temps de juger."],
        village: ["La malédiction de Sombreval est levée. Les cloches sonnent jusqu'au bout de la vallée."], wolves: ["Le château appartient désormais à la meute. Plus aucun voyageur n'en ressortira."]
      },
      boat: {
        intro: ["Le voilier L'Étoile Noire a pris la mer. Au large, plus de retour possible, et un loup s'est caché parmi l'équipage. Regardez votre carte."],
        sleep: ["Les vagues bercent la coque. L'équipage regagne ses hamacs et ferme les yeux.", "La brume avale le pont. La vigie se tait, tout le monde dort.", "Une lanterne se balance, puis s'éteint. Fermez les yeux.", "Le vent tombe d'un coup. Sur l'eau noire, on n'entend plus que les cordages."],
        wake: ["« Terre en vue ? » Non, seulement le soleil. L'équipage monte sur le pont.", "Les mouettes crient au-dessus des mâts : c'est le matin.", "La cloche du quart sonne. Tout le monde sur le pont !", "Le cuisinier frappe sur sa casserole. Un nouveau jour se lève en mer."],
        calm: ["L'équipage est au complet, aucun canot ne manque.", "La mer a été calme et la nuit aussi."],
        discuss: ["Le capitaine rassemble l'équipage : quelqu'un a fouillé la cale.", "Le journal de bord a une page arrachée. Qui l'a prise ?", "Des poils gris près du gouvernail… Qui était de quart ?"],
        vote: ["Tous à la proue : l'équipage doit choisir qui passera sur la planche.", "Le capitaine dégaine son sablier. Votez !"],
        village: ["Le navire entre au port sous les hourras. L'équipage est libre."], wolves: ["L'Étoile Noire dérive, et ce sont des hurlements qui montent de la cale."]
      },
      space: {
        intro: ["Station Orbite 9, à des millions de kilomètres de la Terre. Le scanner a détecté une créature parmi l'équipage. Ouvrez votre dossier secret."],
        sleep: ["Extinction des modules. L'équipage entre en capsule et ferme les yeux.", "L'ordinateur passe en mode nuit. Dans le silence, les étoiles défilent.", "Une alarme clignote puis s'arrête. Capsules fermées, yeux fermés.", "La station passe dans l'ombre de la planète. Tout s'éteint."],
        wake: ["« Bonjour, équipage. » L'ordinateur rallume les couloirs.", "Le soleil surgit derrière la planète. Les capsules s'ouvrent.", "Le café flotte dans la cuisine : début de journée en apesanteur.", "Contrôle des signes vitaux en cours…"],
        calm: ["Tous les signaux sont au vert. Équipage au complet.", "Aucune anomalie cette nuit."],
        discuss: ["Réunion en salle de contrôle : une porte a été ouverte pendant la nuit.", "La caméra du module 4 a été coupée. Par qui ?", "Il manque des rations au garde-manger. Quelqu'un avait très faim."],
        vote: ["Protocole de vote activé. Choisissez qui quittera la station.", "L'ordinateur attend votre décision."],
        village: ["Créature neutralisée. Orbite 9 peut rentrer sur Terre !"], wolves: ["La station ne répond plus. À la radio, la Terre n'entend plus qu'un long hurlement."]
      },
      school: {
        intro: ["Une nuit à l'école ! La classe dort dans le gymnase, mais un élève cache des oreilles bien pointues. Découvrez votre rôle."],
        sleep: ["Le gardien éteint les couloirs. Dans le gymnase, tout le monde ferme les yeux.", "Une craie roule toute seule dans la salle 12. Vite, sous les couvertures !", "L'horloge de la cour sonne minuit. La classe s'endort.", "Dans la bibliothèque, un livre tombe. Chut… on dort."],
        wake: ["La sonnerie retentit : debout, la classe !", "La maîtresse ouvre les rideaux du gymnase.", "Les cartables attendent en rang. C'est le matin.", "On fait l'appel dans la cour."],
        calm: ["Tout le monde répond « présent » !", "Personne ne manque à l'appel."],
        discuss: ["Conseil de classe : qui s'est promené dans les couloirs ?", "Le goûter de la cantine a disparu. Qui a une idée ?", "On a trouvé des empreintes de pattes au tableau !"],
        vote: ["Chacun vote : qui ira au coin ?", "La maîtresse distribue les bulletins. À vous de choisir."],
        village: ["Mystère résolu ! La classe reçoit les félicitations et double récréation."], wolves: ["Les loups ont pris l'école. Demain, le cours de hurlement commence à huit heures."]
      }
    },
    en: {
      colo: {
        intro: ["Welcome to summer camp! Around the fire tonight, they say a wolf has slipped in among the campers. Look at your cards in secret."],
        sleep: ["The counsellor puts out the last lamp. In the tents, everyone closes their eyes.", "The campfire is down to red embers. In the sleeping bags, eyes close.", "A branch snaps behind the showers. Quick, into the tents, eyes shut!", "The moon shines on the lake. The camp falls asleep to the sound of frogs."],
        wake: ["The breakfast bell rings: the whole camp wakes up!", "It smells of hot chocolate. The tents open one by one.", "The sun dries the dew on the canvas. Up you get, campers!", "A counsellor calls the roll by the big oak."],
        calm: ["Everyone is here, even the lost socks!", "The roll call is complete: a quiet night."],
        discuss: ["A meeting over cereal bowls: who left their tent last night?", "There are tracks by the lake. Whose are they?", "The counsellors want to know: who wasn't in their sleeping bag?"],
        vote: ["The camp council must choose. Point at your suspect!", "The whistle blows: time to vote."],
        village: ["The camp is saved! Tonight: songs and marshmallows."], wolves: ["The wolves have taken the camp! They get all the marshmallows."]
      },
      castle: {
        intro: ["A storm has led you to Gloomvale Castle. The count offers you shelter, but one of the guests is not human. Find out who you are."],
        sleep: ["One by one the candles go out. The castle closes its eyes.", "The wind howls in the great chimney. Everyone locks their door and sleeps.", "On the twelfth stroke, the portraits seem to watch you. Sleep.", "A suit of armour creaks down the hall. The guests close their eyes."],
        wake: ["A maid draws the heavy curtains: daylight enters the castle.", "The drawbridge comes down in the morning mist.", "The ravens leave the tower. The castle awakens.", "In the dining hall, the places are counted."],
        calm: ["Every chair is taken. The night spared the castle.", "Nothing but cobwebs: no one is missing."],
        discuss: ["The count gathers his guests in the library. One of you is lying.", "There are claw marks on the crypt door. Who can explain them?", "A secret passage lies open behind the tapestry. Who used it?"],
        vote: ["The castle court is in session. Name the culprit!", "The count raises his goblet: it is time to judge."],
        village: ["The curse of Gloomvale is lifted. Bells ring across the valley."], wolves: ["The castle now belongs to the pack. No traveller will ever leave it."]
      },
      boat: {
        intro: ["The Black Star has set sail. There is no turning back, and a wolf is hiding among the crew. Look at your card."],
        sleep: ["Waves rock the hull. The crew climb into their hammocks and close their eyes.", "Fog swallows the deck. The lookout falls silent, everyone sleeps.", "A lantern swings, then goes out. Close your eyes.", "The wind drops at once. On the black water, only the ropes creak."],
        wake: ["\"Land ahoy?\" No, only the sun. The crew come up on deck.", "Gulls cry above the masts: it is morning.", "The watch bell rings. All hands on deck!", "The cook bangs a pan. A new day dawns at sea."],
        calm: ["All hands accounted for, no lifeboat is missing.", "The sea was calm, and so was the night."],
        discuss: ["The captain gathers the crew: someone has searched the hold.", "A page is torn from the logbook. Who took it?", "Grey fur by the helm… Who was on watch?"],
        vote: ["Everyone to the bow: the crew must choose who walks the plank.", "The captain turns the hourglass. Vote!"],
        village: ["The ship sails into port to loud cheers. The crew is free."], wolves: ["The Black Star drifts on, and howls rise from the hold."]
      },
      space: {
        intro: ["Orbit 9 station, millions of miles from Earth. The scanner has found a creature among the crew. Open your secret file."],
        sleep: ["Modules powering down. The crew enter their pods and close their eyes.", "The computer switches to night mode. Stars drift by in silence.", "An alarm blinks, then stops. Pods closed, eyes closed.", "The station moves into the planet's shadow. Lights out."],
        wake: ["\"Good morning, crew.\" The computer lights up the corridors.", "The sun bursts out from behind the planet. The pods open.", "Coffee floats in the galley: a new weightless day.", "Checking vital signs…"],
        calm: ["All signals are green. Full crew.", "No anomaly last night."],
        discuss: ["Meeting in the control room: a door was opened last night.", "The camera in module 4 was switched off. By whom?", "Rations are missing from the store. Someone was very hungry."],
        vote: ["Voting protocol active. Choose who leaves the station.", "The computer awaits your decision."],
        village: ["Creature neutralised. Orbit 9 can go home!"], wolves: ["The station no longer answers. Over the radio, Earth hears only a long howl."]
      },
      school: {
        intro: ["A night at school! The class is sleeping in the gym, but one pupil is hiding very pointy ears. Find out your role."],
        sleep: ["The caretaker switches off the corridors. In the gym, everyone closes their eyes.", "A piece of chalk rolls by itself in room 12. Quick, under the blankets!", "The playground clock strikes midnight. The class falls asleep.", "A book falls in the library. Shh… we're sleeping."],
        wake: ["The bell rings: wake up, class!", "The teacher opens the gym curtains.", "The school bags wait in a row. It's morning.", "The register is called in the playground."],
        calm: ["Everyone answers \"here!\"", "No one is missing from the register."],
        discuss: ["Class council: who was wandering in the corridors?", "The canteen snacks have vanished. Any ideas?", "There are paw prints on the blackboard!"],
        vote: ["Everyone votes: who goes to the corner?", "The teacher hands out the ballots. Your choice."],
        village: ["Mystery solved! The class gets double break."], wolves: ["The wolves have taken the school. Howling lessons start at eight tomorrow."]
      }
    }
  };

  // Commentaire sur ce qui vient d'arriver : seulement ce que tout le monde sait déjà
  function arc(kind, p, custom) {
    const g = p.g, T = window.LGI18n.t;
    if (!g) return "";
    if (kind === "sleep" && g.day > 0) {
      const v = (g.voteLog || []).filter((x) => x.day === g.day).slice(-1)[0];
      if (!v || !v.out) return T("arc.none");
      const r = g.roles[v.out];
      if (g.alive[v.out]) return "";
      if (!r) return T("arc.out");
      return T(window.LG.isWolf(r) || (custom(r) && custom(r).team === "wolves") ? "arc.wolf" : "arc.innocent");
    }
    if (kind === "discuss" && g.day > 1) {
      const n = g.seat.filter((id) => g.alive[id]).length;
      if (n * 2 <= g.seat.length) return T("arc.many", { n });
    }
    return "";
  }

  function line(kind, p, base, custom) {
    const I = window.LGI18n, st = p.settings, g = p.g;
    const key = ["village", "wolves"].includes(kind) ? "win" : kind;
    const own = (st.texts || {})[key];
    const pack = (S[I.lang()] || {})[st.story];
    let list = own && own.length ? own : pack && pack[kind];
    if (!list && ["sleep", "wake", "calm", "discuss", "vote"].includes(kind)) list = [base].concat(I.t("v." + kind).split("|"));
    if (!list || !list.length) return base;
    // décalage propre à la partie, puis une phrase différente à chaque fois
    const turn = !g ? 0 : kind === "sleep" ? g.n - 1 : Math.max(0, g.day - 1);
    let h = 0;
    for (const c of p.code + (g ? g.seat.join("") : "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const text = list[(h + turn) % list.length], a = arc(kind, p, custom);
    return a ? a + " " + text : text;
  }

  window.LGStory = { line, fits: (k, age) => !(age === "kids" && LEVEL[k] > 0), langs: Object.keys(S) };
})();
