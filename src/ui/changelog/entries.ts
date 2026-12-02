/**
 * What changed in each version, written for players (not for developers).
 * Newest first. Every text has a Spanish and an English version.
 *
 * To publish a release: add an entry at the top, with the next version, today's
 * date (YYYY-MM-DD, UTC) and a few short lines, then bump `version` in
 * package.json. Keep each line to what the player notices.
 */
export type ChangeKind = 'new' | 'improved' | 'fixed'

export interface Localized {
  es: string
  en: string
}

export interface ChangeItem {
  kind: ChangeKind
  text: Localized
}

export interface ChangelogEntry {
  /** MAJOR.MINOR.PATCH */
  version: string
  /** YYYY-MM-DD (UTC). */
  date: string
  title: Localized
  items: ChangeItem[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.20.0',
    date: '2026-12-02',
    title: { es: 'Estados como en los juegos, ataques a todos y fichas por tipo', en: 'Game-like statuses, spread moves and per-type tokens' },
    items: [
      { kind: 'new', text: { es: 'Veneno: los ataques de tipo Veneno pueden envenenar al salvaje que golpean, y un salvaje envenenado pierde vida en cada turno (cada ataque de tu equipo en esa oleada). Tóxico y Polvo Veneno pasan a ser técnicas activables, como Somnífero.', en: 'Poison: Poison-type attacks can poison the wild they hit, and a poisoned wild loses HP every turn (each attack of your team in that wave). Toxic and Poison Powder become activable techniques, like Sleep Powder.' } },
      { kind: 'new', text: { es: 'Ataques a todos (Terremoto, Surf, Onda Ígnea…): siguen haciendo daño normal y a veces se activan y golpean a todos los salvajes de la oleada. Se muestran como «Daño + Activable».', en: 'Spread moves (Earthquake, Surf, Heat Wave…): they still deal normal damage and sometimes activate to hit every wild of the wave. They show as «Damage + Activable».' } },
      { kind: 'improved', text: { es: 'Las fichas de daño van separadas por tipo: puedes mandar el Fuego de tu Charmander a un salvaje y su golpe Normal a otro. Cada ficha es un ataque y recibe su contraataque.', en: "Damage tokens are split by type: you can send your Charmander's Fire to one wild and its Normal hit to another. Each token is an attack and gets its counterattack." } },
      { kind: 'improved', text: { es: 'Parálisis y sueño: la parálisis se activa más a menudo, pero un salvaje paralizado solo deja de contraatacar 1 de cada 4 veces; dormido nunca contraataca. Inmunidades como en los juegos: Eléctrico no se paraliza, Onda Trueno no afecta a Tierra, los polvos no afectan a Planta y Veneno y Acero no se envenenan.', en: 'Paralysis and sleep: paralysis triggers more often, but a paralyzed wild only skips its counterattack 1 time in 4; asleep it never strikes back. Immunities as in the games: Electric cannot be paralyzed, Thunder Wave does not affect Ground, powders do not affect Grass and Poison and Steel cannot be poisoned.' } },
      { kind: 'improved', text: { es: 'Nueva ventana «Ver técnicas» en la ficha de cada Pokémon: todas sus técnicas ordenadas, cuántas conoce de las posibles y por qué le faltan las demás (nivel, MT o la suerte de ese Pokémon).', en: "New «See techniques» window in each Pokémon's sheet: all its techniques in order, how many of the possible ones it knows and why it lacks the rest (level, TM or that Pokémon's luck)." } },
      { kind: 'improved', text: { es: 'La Pokédex muestra la probabilidad de aparición de todas las especies, también las que aún no has visto.', en: "The Pokédex shows the spawn chance of every species, including the ones you haven't seen yet." } },
      { kind: 'fixed', text: { es: 'En sesiones largas, cada técnica activada solo se puede usar en la oleada de los 25 minutos en que se activó, como el daño.', en: 'In long sessions, each activated technique can only be used in the wave of the 25 minutes it activated in, like damage.' } },
    ],
  },
  {
    version: '0.19.0',
    date: '2026-12-02',
    title: { es: 'Ritmo pomodoro: descansar y volver tiene premio', en: 'Pomodoro rhythm: resting and coming back pays off' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Ritmo pomodoro: si completas el descanso y empiezas la siguiente sesión en los 10 minutos tras terminarlo, esa sesión da +5 % de EXP y puntos. Cada ciclo seguido suma otro 5 %, hasta +15 %. Una cuenta atrás te avisa del tiempo que te queda, y al acabar el descanso suena el aviso (y llega una notificación si tienes la página cerrada).',
          en: 'Pomodoro rhythm: finish your break and start the next session within 10 minutes of its end, and that session gives +5 % EXP and points. Each cycle in a row adds another 5 %, up to +15 %. A countdown shows the time left, and when the break ends you hear the chime (and get a notification if the page is closed).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Los descansos largos curan más: +10 % de Energía con 5 minutos, +15 % con 10 y +20 % con 15. Una sesión de 25 min se gana el de 5, una de 50 el de 10 y una de 75 o más el de 15; cada 4 ciclos seguidos toca descanso largo.',
          en: 'Longer breaks heal more: +10 % Energy for 5 minutes, +15 % for 10 and +20 % for 15. A 25-minute session earns the 5-minute one, a 50-minute one the 10 and 75 minutes or more the 15; every 4 cycles in a row you get a long break.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Los caramelos de compañero ahora llegan en cada sesión de 25 min o más, hasta 10 al día por línea: el líder llega al tope en 5 sesiones y el resto del equipo en 10. En los resultados ves cuántos lleva hoy cada línea.',
          en: 'Partner candies now come with every session of 25 min or more, up to 10 a day per line: the leader reaches the cap in 5 sessions and the rest of the team in 10. The results show how many each line has today.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'El tipo Eléctrico ya no pierde su bonus por descansar: los minutos de un descanso completo no cuentan para su «15 minutos después de la anterior».',
          en: 'The Electric type no longer loses its bonus when you rest: the minutes of a finished break do not count toward its "15 minutes after the last one".',
        },
      },
    ],
  },
  {
    version: '0.18.3',
    date: '2026-12-01',
    title: { es: 'Rankings con todos los rangos por defecto', en: 'Leaderboards show all ranks by default' },
    items: [
      {
        kind: 'improved',
        text: {
          es: 'Al abrir la Liga, los rankings muestran todos los rangos a la vez. Si quieres ver solo uno (el tuyo u otro), lo eliges en el selector de rango.',
          en: 'When you open the League, the leaderboards show all ranks at once. If you want just one (yours or another), pick it in the rank selector.',
        },
      },
    ],
  },
  {
    version: '0.18.2',
    date: '2026-12-01',
    title: { es: 'Caramelos de compañero hasta 3 veces al día', en: 'Partner candies up to 3 times a day' },
    items: [
      {
        kind: 'improved',
        text: {
          es: 'Los caramelos de compañero ahora se cobran en tus 3 primeras sesiones del día de 25 min o más (antes solo en la primera). Cada una da caramelos a todas las líneas de tu equipo, con uno más para el líder.',
          en: 'Partner candies are now paid in your first 3 sessions of the day of 25 min or more (before, only the first). Each one gives candies to every line on your team, with one extra for the leader.',
        },
      },
    ],
  },
  {
    version: '0.18.1',
    date: '2026-11-23',
    title: { es: 'Tamaños de Pokémon más fieles y menú lateral ocultable', en: 'More faithful Pokémon sizes and a hideable side menu' },
    items: [
      {
        kind: 'fixed',
        text: {
          es: 'Los Pokémon ya se ven con su tamaño relativo real: un Charizard, un Snorlax o un Moltres se ven claramente más grandes que un Pidgey o un Dratini (antes los grandes se encogían para caber y quedaban casi igual de altos que los pequeños). Ninguno se sale de su cuadro, y los cuadros del equipo y de las oleadas son más altos para que quepan los grandes.',
          en: 'Pokémon now show their real relative size: a Charizard, a Snorlax or a Moltres look clearly bigger than a Pidgey or a Dratini (before, big ones were shrunk to fit and ended up almost as tall as small ones). None sticks out of its frame, and the team and wave frames are taller so big ones fit.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'El menú lateral se puede ocultar con el botón de hamburguesa (☰): el menú se desliza hacia un lado, el botón se mueve con él y sus rayas se convierten en una ✕ mientras está abierto. Para volver a mostrarlo, el botón queda arriba a la izquierda; se recuerda tu elección. En el móvil la barra inferior sigue igual.',
          en: 'The side menu can be hidden with the hamburger button (☰): the menu slides aside, the button moves with it and its bars turn into a ✕ while it is open. To show it again the button stays at the top left; your choice is remembered. On phones the bottom bar stays as it was.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'La Mochila está más limpia: cada objeto muestra solo su descripción, sin la lista de Pokémon que pueden usarlo.',
          en: 'The Bag is cleaner: each item only shows its description, without the list of Pokémon that can use it.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Tu personaje ahora también aparece junto a tu equipo en el Inicio, al descansar, al reclamar la sesión y en los resultados (antes solo salía durante la sesión).',
          en: 'Your character now also stands next to your team on Home, during the break, when you claim the session and in the results (before it only showed during the session).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'En el Perfil, tu personaje y tu compañero aparecen juntos en la tarjeta de arriba, y el botón «Cambiar personaje» está ahí mismo (se quitó el panel repetido de abajo).',
          en: 'In the Profile, your character and your partner now stand together in the top card, with the «Change character» button right there (the repeated panel below is gone).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Iconos del menú más claros: la Caja ahora es un PC, la Mochila una mochila, el Equipo una Poké Ball, la Pokédex un aparato con pantalla y los Eventos un calendario. En el menú de iconos ves el nombre al pasar el cursor.',
          en: 'Clearer menu icons: the Box is now a PC, the Bag a backpack, the Team a Poké Ball, the Pokédex a device with a screen and Events a calendar. In the icon-only menu you see the name on hover.',
        },
      },
    ],
  },
  {
    version: '0.18.0',
    date: '2026-11-23',
    title: { es: 'Mejores salvajes al subir de liga', en: 'Better wilds as you climb leagues' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Cada rango de liga que subes mejora a los Pokémon salvajes: sus IVs salen con un mínimo cada vez más alto (de 0 en Liga Base 1 a 18 en Liga Maestra) y la habilidad oculta aparece con más frecuencia (del 5 % al 20 %). Subir de liga ya no es solo más salvajes y más evolucionados: también salen mejores.',
          en: 'Every league rank you climb improves the wild Pokémon: their IVs roll with a higher and higher minimum (from 0 in Base League 1 to 18 in Master League) and the hidden ability shows up more often (from 5% to 20%). Climbing leagues is no longer just more and more evolved wilds: they are better too.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Al subir de rango, el aviso te dice que tus salvajes mejoran, y en la pantalla de Liga ves cuánto mejoran en cada liga.',
          en: 'When you rank up, the notice tells you your wilds got better, and the League screen shows how much better they get in each league.',
        },
      },
    ],
  },
  {
    version: '0.17.0',
    date: '2026-11-23',
    title: { es: 'Ditto se transforma en tu equipo', en: 'Ditto transforms into your teammates' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Transformación de Ditto: desde su ficha elige a un compañero de tu equipo y Ditto se transforma con una animación (en versión brillante si tu Ditto es brillante). Mientras ese compañero siga en el equipo, Ditto usa sus tipos (condiciones, ventaja de tipo y bonus de tipos del equipo) y sus técnicas, tantas como huecos tenga Ditto, con el Dominio del compañero. Sus puntos, su Energía y su Captura siguen saliendo de sus propios stats. Si sacas al copiado del equipo, Ditto vuelve a ser Ditto.',
          en: "Ditto's Transform: from its sheet, pick a teammate and Ditto transforms with an animation (shiny if your Ditto is shiny). While that teammate stays in the team, Ditto uses its types (conditions, type advantage and the team-type bonus) and its techniques, as many as Ditto has slots, with the teammate's Mastery. Its points, Energy and Catch still come from its own stats. If you take the copied Pokémon out of the team, Ditto goes back to being Ditto.",
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Si empiezas una sesión (sola o con amigos) con un Ditto sin transformar, antes de ver los resultados te pregunta a quién copiar (un compañero o al azar) y se transforma con su animación; después queda transformado. En el escenario, el equipo y las escenas de grupo, tu Ditto se ve ya como su copia.',
          en: 'If you start a session (solo or with friends) with an untransformed Ditto, before the results it asks who to copy (a teammate or a random one) and transforms with its animation; after that it stays transformed. On the stage, in the team and in the group scenes, your Ditto already looks like its copy.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Transformación ya no da «+15 % de puntos y de Puntos de captura»: ahora Ditto copia de verdad (antes solo llevaba una técnica pasiva, sin ataques, y sacaba energía Normal al 50 %). En el informe de sesión ves a quién copió y qué técnicas usó.',
          en: 'Transform no longer gives «+15% points and Capture Points»: Ditto now really copies (before it only carried one passive technique, no attacks, and produced Normal energy at 50%). The session report shows who it copied and which techniques it used.',
        },
      },
    ],
  },
  {
    version: '0.16.0',
    date: '2026-11-22',
    title: { es: 'Tu personaje y tu equipo en el grupo', en: 'Your character and team in the group' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'En «Estudiar con amigos» cada jugador aparece como una escena: su personaje junto a su líder, más grande, y los otros cinco Pokémon detrás, con sprites completos (los brillantes se ven brillantes). Tú sales siempre el primero. Se ve en la sala previa y durante la sesión; quien ya salió o terminó se ve atenuado. Tu personaje también aparece junto a tu equipo en el escenario de cualquier sesión, en solitario o en grupo.',
          en: 'In «Study with friends» every player now appears as a scene: their character next to their leader, drawn bigger, with the other five Pokémon behind, all as full sprites (shinies look shiny). You always come first. You see it in the lobby and during the session; whoever left or finished is dimmed. Your character also stands next to your team on the stage of any session, solo or in a group.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Elige tu personaje en el Perfil entre 1500 entrenadores y entrenadoras: busca por nombre, recorre los grupos (destacados, clásicos, de otros juegos o de autores), prueba «Sorpréndeme» y mira cómo quedas junto a tu líder antes de confirmar. Si no eliges ninguno, se te asigna uno por defecto que no cambia.',
          en: 'Pick your character in your Profile from 1500 trainers: search by name, browse the groups (featured, classic, older games or fan art), try «Surprise me» and see how you look next to your leader before you confirm. If you do not pick one, you get a default that never changes.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Si el grupo tiene más de cuatro jugadores, una flecha a la derecha pasa a los siguientes cuatro (el grupo puede ser de hasta ocho). El equipo solo lo ven quienes están en el grupo, mientras dura.',
          en: 'If the group has more than four players, an arrow on the right moves on to the next four (a group can have up to eight). Only the people in the group see your team, and only while it lasts.',
        },
      },
    ],
  },
  {
    version: '0.15.0',
    date: '2026-11-17',
    title: { es: 'Caramelos de compañero', en: 'Partner candies' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Cada día, tu primera sesión de 25 minutos o más da caramelos a todas las líneas de tu equipo: 1 a cada una y 2 a la de tu líder. Así puedes juntar los caramelos para evolucionar a tu inicial y al resto de tu equipo, aunque casi nunca aparezcan en el campo. La pantalla de resultados muestra cuántos recibió cada uno.',
          en: 'Each day, your first session of 25 minutes or more gives candies to every line on your team: 1 to each and 2 to the line of your leader. You can now save up the candies to evolve your starter and the rest of your team, even if they almost never show up in the wild. The results screen shows how many each one got.',
        },
      },
    ],
  },
  {
    version: '0.14.0',
    date: '2026-11-17',
    title: { es: 'Curaciones entre compañeros', en: 'Heals between group members' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Al terminar una sesión de grupo, en cada oleada puedes ofrecer una curación de +20 de energía a un Pokémon de un compañero (a compañeros distintos). Le llega aunque siga estudiando: la acepta o la rechaza cuando termine su sesión, y caduca a las 12 horas. Si la rechaza, puedes enviarla a otro.',
          en: 'After a group session, on each wave you can offer a +20 energy heal to a Pokémon of a group member (to different members). It reaches them even while they study: they accept or decline it once their session is over, and it expires after 12 hours. If they decline, you can send it to someone else.',
        },
      },
    ],
  },
  {
    version: '0.13.1',
    date: '2026-11-17',
    title: { es: 'Estudiar en grupo da más', en: 'Studying in a group pays more' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Estudiar con amigos da ahora un bonus a todo tu equipo: hasta +5 % de puntos y EXP, en proporción al tiempo que estudias acompañado, tengas o no Pokémon de tipo Hada. Además, el Polvo de la sesión sube hasta +10 %. Los Hada siguen ganando su bonus aparte.',
          en: 'Studying with friends now gives your whole team a bonus: up to +5% points and EXP, in proportion to the time you study together, whether or not you have Fairy-type Pokémon. Session Dust also grows by up to +10%. Fairy types still get their own bonus on top.',
        },
      },
    ],
  },
  {
    version: '0.13.0',
    date: '2026-11-16',
    title: { es: 'Progreso a largo plazo y Caja con límite', en: 'Long-term progression and a limited Box' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Las ligas tienen rangos: Base 1-5, Super 1-5, Ultra 1-5 y Maestra 1-25. Cada rango trae oleadas más grandes (de 2 a 10 salvajes) y Pokémon más evolucionados: 2.ª forma desde Super, 3.ª desde Ultra y legendarios solo en Maestra. Cada rango nuevo de la semana da Polvo, y los 3 primeros de cada rango en tu país ganan Polvo al cerrar la semana. El ranking muestra primero tu rango en tu país.',
          en: 'Leagues now have ranks: Base 1-5, Super 1-5, Ultra 1-5 and Master 1-25. Each rank brings bigger waves (2 to 10 wild Pokémon) and more evolved Pokémon: 2nd forms from Super, 3rd forms from Ultra and legendaries only in Master. Each new rank of the week gives Dust, and the top 3 of each rank in your country win Dust when the week closes. The ranking shows your rank in your country first.',
        },
      },
      {
        kind: 'new',
        text: {
          es: '¡Kanto al completo! Ya pueden aparecer los 151 Pokémon de la primera región (más de 100 especies nuevas), con sus habilidades y 41 técnicas especiales nuevas como Canto, Espora, Danza Espada o Transformación. Con tantas especies, los iniciales son ahora más difíciles de encontrar.',
          en: 'All of Kanto is here! All 151 Pokémon of the first region can now appear (over 100 new species), with their abilities and 41 new special techniques such as Sing, Spore, Swords Dance or Transform. With so many species, starters are now harder to find.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'El nivel máximo de tus Pokémon se desbloquea con más especies en la Pokédex, en proporción a las nuevas: nivel 40 con 70 especies, 50 con 100 y 60 con 140.',
          en: 'Your Pokémon\'s level cap now unlocks with more species in the Pokédex, in proportion to the new ones: level 40 at 70 species, 50 at 100 and 60 at 140.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Cuando el equipo de PokeFocus cambia las reglas del juego o te hace un regalo, puede dejarte un mensaje: una ventana breve, solo en un momento tranquilo (nunca durante una sesión), que sale una sola vez.',
          en: 'When the PokeFocus team changes the game rules or sends you a gift, it can leave you a message: a short window, only at a calm moment (never during a session), shown just once.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'La Caja tiene capacidad: 150 Pokémon al empezar, +25 cada 5 niveles de entrenador, hasta 400. Si está llena, tu captura queda pendiente y puedes cambiarla por otro Pokémon, convertirla en caramelos o guardarla cuando haya sitio.',
          en: 'The Box now has a capacity: 150 Pokémon at the start, +25 every 5 trainer levels, up to 400. When it is full, your catch waits as pending and you can swap it for another Pokémon, turn it into candies or keep it once there is room.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Subir de nivel es rápido al principio y más lento después del nivel 20, para que haya objetivos durante años. Los caramelos cuestan algo más de Polvo a niveles altos.',
          en: 'Leveling is fast at the start and slower after level 20, so there are goals for years. Candies cost a bit more Dust at high levels.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Lanzar una Ball ya no hace atacar solos a los Pokémon que no has asignado: decides tú quién ataca en cada oleada (con la preferencia Auto, sigue atacando todo el equipo).',
          en: 'Throwing a Ball no longer makes the Pokémon you have not assigned attack on their own: you decide who attacks each wave (with the Auto preference, the whole team still attacks).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'La app aguanta mucha más gente a la vez: el ranking carga más rápido y hay protecciones contra abusos y sobrecargas.',
          en: 'The app handles many more people at once: the leaderboard loads faster and there are protections against abuse and overload.',
        },
      },
    ],
  },
  {
    version: '0.12.0',
    date: '2026-11-15',
    title: { es: 'Intercambios y objetos avanzados', en: 'Trades and advanced items' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Intercambios con amigos: ofrece un Pokémon, tu amigo elige qué te da a cambio y los dos confirman. Kadabra, Machoke, Graveler y Haunter evolucionan al llegar. Necesitas 3 días de amistad y cuesta algo de Polvo. El Pokémon conserva su mote.',
          en: 'Trades with friends: offer a Pokémon, your friend picks what to give you back and you both confirm. Kadabra, Machoke, Graveler and Haunter evolve when they arrive. You need 3 days of friendship and it costs some Dust. The Pokémon keeps its nickname.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Objetos avanzados en la ficha de cada Pokémon: MT (nivel 15), Teracristalización (nivel 20), Menta a elegir (nivel 25), Cápsula Habilidad (nivel 30) y Chapas (nivel 40, solo en eventos). Salen en las misiones semanales según tu nivel de entrenador; los Teralitos empiezan a salir en el nivel 15.',
          en: 'Advanced items on each Pokémon’s page: TMs (level 15), Terastallization (level 20), Choice Mint (level 25), Ability Capsule (level 30) and Bottle Caps (level 40, events only). They come from weekly missions depending on your trainer level; Tera Shards start dropping at level 15.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'En la Pokédex ves con qué frecuencia aparece cada especie a tu nivel («≈1 de cada N salvajes»), con un «?» que lo explica. En los eventos, las especies destacadas que aún no pueden aparecer a tu nivel se marcan con «Desde nv. N».',
          en: 'In the Pokédex you can see how often each species appears at your level (“≈1 in N wild Pokémon”), with a “?” that explains it. In events, featured species that can’t appear at your level yet are marked “From lv. N”.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Nueva página de Perfil (toca tu tarjeta de entrenador): tu nivel y la EXP que te falta, el premio del próximo nivel, tu racha, lo que desbloqueas en cada nivel y tus estadísticas de estudio.',
          en: 'New Profile page (tap your trainer card): your level and the EXP you still need, the next level’s reward, your streak, what each level unlocks and your study stats.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Las misiones semanales ya no dan Ultra Balls (ahora dan Super Balls, pociones y Polvo); a cambio, cada 5 niveles de entrenador recibes una Ultra Ball extra.',
          en: 'Weekly missions no longer give Ultra Balls (they now give Great Balls, potions and Dust); in exchange, every 5 trainer levels you get an extra Ultra Ball.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Caja: botón «Seleccionar» para soltar varios Pokémon a la vez, con un resumen de los caramelos que ganas y avisos si hay shiny, legendarios o Pokémon con mote.',
          en: 'Box: a “Select” button to release several Pokémon at once, with a summary of the candies you get and warnings for shinies, legendaries or nicknamed Pokémon.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'En el móvil, el menú de abajo tiene Inicio, Caja, Equipo, Misiones y «Más» con el resto. Los avisos ya no se amontonan y los consejos siempre caben en pantalla.',
          en: 'On phones, the bottom menu has Home, Box, Team, Missions and “More” with the rest. Notices no longer pile up and tips always fit on screen.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'El desglose de puntos muestra «Reclamado tarde» como paso propio, y los caramelos de la Mochila ya no listan los Pokémon de su línea.',
          en: 'The points breakdown shows “Claimed late” as its own step, and Bag candies no longer list the Pokémon of their line.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Los Pokémon grandes (Moltres, Articuno, Charizard…) ya no se salen de su recuadro en la sesión, la ficha, la Pokédex, la elección de inicial ni la evolución.',
          en: 'Big Pokémon (Moltres, Articuno, Charizard…) no longer stick out of their frame in the session, the Pokémon page, the Pokédex, the starter choice or the evolution.',
        },
      },
    ],
  },
  {
    version: '0.11.0',
    date: '2026-11-10',
    title: { es: 'Eventos', en: 'Events' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Nueva página de Eventos: mira los eventos activos, los próximos y los pasados, con sus fechas en tu hora, las especies destacadas, el shiny o los legendarios del evento, los objetos que pueden caer y sus misiones.',
          en: 'New Events page: see active, upcoming and past events, with their dates in your time zone, featured species, the event’s shiny or legendary boost, the items that can drop and its missions.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Durante un evento, sus especies destacadas aparecen más (con la marca «Destacada» en la oleada), pueden caer objetos del evento (los ves en Resultados) y hay misiones propias que puedes reclamar hasta 7 días después de que termine. Un aviso en el inicio te dice cuándo hay uno activo.',
          en: 'During an event its featured species show up more often (marked “Featured” in the wave), event items can drop (you see them in Results) and it has its own missions, which you can claim up to 7 days after it ends. A banner on the home screen tells you when one is on.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Cuando empieza un evento te sale una ventana con su imagen, su descripción y las especies destacadas. Nunca aparece mientras estudias: espera a que termines.',
          en: 'When an event starts, a window shows you its image, its description and the featured species. It never appears while you study: it waits until you finish.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'En el móvil, el panel para lanzar la Ball ya no tapa a los salvajes de la oleada.',
          en: 'On phones, the ball-throwing panel no longer covers the wild Pokémon in the wave.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Subir de nivel de entrenador ahora tiene premio: Polvo y Poké Balls en cada nivel, Super Balls y una Poción cada 5 niveles y Ultra Balls cada 10. Una ventana de «¡Felicidades!» te cuenta lo que ganaste (nunca mientras estudias).',
          en: 'Leveling up as a trainer now pays off: Dust and Poké Balls every level, Great Balls and a Potion every 5 levels and Ultra Balls every 10. A “Congratulations!” window tells you what you got (never while you study).',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'La Mochila tiene su propia página: busca tus objetos por nombre, fíltralos por tipo (Balls, curación, evolución, caramelos, objetos de evento…) y mira para qué sirve cada uno y en qué Pokémon puedes usarlo.',
          en: 'The Bag has its own page: search your items by name, filter them by kind (Balls, healing, evolution, candies, event items…) and see what each one does and which Pokémon can use it.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'La Ball de Estudio ya no hace que tu equipo ataque solo ni le quita Energía: después de usarla puedes seguir eligiendo a qué salvaje ataca cada Pokémon. Ahora sirve con salvajes base de nivel 9 o menor al principio, y ese límite sube con tu nivel de entrenador hasta 25.',
          en: 'The Study Ball no longer makes your team attack on its own or costs it Energy: after using it you can still choose which wild Pokémon each of yours attacks. It now works on base wild Pokémon of level 9 or lower at first, and that limit rises with your trainer level up to 25.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'La «Energía de captura» de las técnicas de daño ahora se llama «Puntos de captura», para no confundirla con la Energía (la vida) de tus Pokémon.',
          en: '“Catch energy” from damage techniques is now called “Capture Points”, so it isn’t confused with your Pokémon’s Energy (their HP).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'En «Sumar desde la Caja», el nombre de cada Pokémon abre su ficha completa.',
          en: 'In “Add from the Box”, each Pokémon’s name opens its full page.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Varios arreglos de diseño: los Pokémon grandes (como Machamp) ya no se salen de su tarjeta, y a 390 px el mote en «Energía del equipo», los globos de ayuda que se salían de la pantalla y los equipos guardados con seis Pokémon.',
          en: 'Several layout fixes: big Pokémon (like Machamp) no longer stick out of their card, and at 390 px the nickname in “Team Energy”, help bubbles that went off screen and saved teams with six Pokémon.',
        },
      },
    ],
  },
  {
    version: '0.10.0',
    date: '2026-11-10',
    title: { es: 'Sesiones largas y números claros', en: 'Long sessions and clear numbers' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Al pasar el ratón por la probabilidad de captura (o tocarla bajo el botón Lanzar) ves de dónde sale: el ratio de captura de la especie, la vida que le queda, la Ball, el estado y las habilidades, y cuánto subiría si lo duermes, lo paralizas o usas una Ultra Ball.',
          en: 'Hover over the catch chance (or tap it under the Throw button) to see where it comes from: the species’ capture rate, its remaining HP, the ball, its status and your abilities, and how much it would rise if you put it to sleep, paralyze it or use an Ultra Ball.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Abandonar una sesión larga ya no lo pierde todo: si planeaste más de 25 min y llevas al menos 15, conservas los puntos, la EXP y el Polvo de los minutos estudiados y una oleada por cada bloque de 25 min completo. La confirmación te dice exactamente qué conservas.',
          en: 'Giving up a long session no longer loses everything: if you planned more than 25 min and have studied at least 15, you keep the points, EXP and Dust of the minutes you studied and one wave per full 25-min block. The confirmation tells you exactly what you keep.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Al pasar el ratón (o tocar) por Daño, Pasiva o Activable de una técnica ves cuándo se activa y con qué probabilidad, con los números de ese Pokémon. En las de daño, también para qué sirven los Puntos de captura.',
          en: 'Hover over or tap Damage, Passive or Activable on a technique to see when it triggers and how likely it is, with that Pokémon’s own numbers. Damage techniques also explain what Capture Points are for.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Resultados: un desglose de cómo se calculan tus puntos (base, condición, Vínculo, Foco, Aguante, habilidades y rendimiento diario), para el equipo y para cada Pokémon.',
          en: 'Results: a breakdown of how your points are calculated (base, condition, Bond, Focus, Grit, abilities and daily yield), for the team and for each Pokémon.',
        },
      },
    ],
  },
  {
    version: '0.9.0',
    date: '2026-11-10',
    title: { es: 'Combate, Energía y gestión del equipo', en: 'Combat, Energy and team management' },
    items: [
      {
        kind: 'improved',
        text: {
          es: 'Mandar a un Pokémon contra un salvaje es un ataque definitivo: el salvaje le contraataca a él. Si antes lo duermes o lo paralizas, no puede responder. Si falla una Ball, el contraataque va siempre a tu líder.',
          en: 'Sending a Pokémon against a wild one is a final attack: the wild one strikes back at it. Put it to sleep or paralyze it first and it can’t answer. When a Ball fails, the counterattack always goes to your leader.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Los salvajes pegan más fuerte (×1,5), pero cada acción gasta menos Energía: un Pokémon aguanta unas 4–6 sesiones seguidas sin descanso. Ves la Energía de todo el equipo durante la sesión y en las oleadas.',
          en: 'Wild Pokémon hit harder (×1.5), but each action costs less Energy: a Pokémon lasts about 4–6 back-to-back sessions without breaks. You can see the whole team’s Energy during the session and in the waves.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Motes: ponle a cada Pokémon un nombre propio de hasta 12 caracteres desde su ficha.',
          en: 'Nicknames: give each Pokémon a name of its own, up to 12 characters, from its detail page.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Equipos guardados: guarda tu equipo con un nombre y cámbiate a él con un toque, en Equipo o en el inicio antes de empezar.',
          en: 'Saved teams: save your team under a name and switch to it in one tap, from Team or from the home screen before you start.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Desde la ficha de un Pokémon puedes meterlo en el equipo o cambiarlo por otro, con una comparación antes de confirmar.',
          en: 'From a Pokémon’s detail page you can add it to the team or swap it for another member, with a comparison before you confirm.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Tras cada actualización, una ventana te cuenta qué hay de nuevo (solo una vez y nunca en mitad de una sesión).',
          en: 'After each update, a window tells you what’s new (only once, and never in the middle of a session).',
        },
      },
    ],
  },
  {
    version: '0.8.0',
    date: '2026-11-09',
    title: { es: 'Música en los descansos y arreglos', en: 'Break music and fixes' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Música de los descansos: ahora puedes silenciarla con el botón «Música» de la pantalla de descanso, sin salir de ella, y desde Ajustes → Sonido. Los efectos y el aviso de fin siguen sonando.',
          en: 'Break music: you can now mute it with the “Music” button on the break screen without leaving it, and from Settings → Sound. Sound effects and the end chime keep playing.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Si eliges un salvaje donde la Ball de Estudio no sirve, se cambia sola a una Ball válida. Con una sala de estudio en grupo abierta, el botón Empezar individual se desactiva y explica por qué.',
          en: 'If you pick a wild Pokémon the Study Ball can’t be used on, the ball switches to a valid one. With a study group room open, the solo Start button is disabled and says why.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Reclamar antes de tiempo ahora explica por qué no se puede, y los avisos de nombre o país bloqueados muestran la fecha exacta en que se desbloquean.',
          en: 'Claiming too early now explains why it can’t be done, and the locked name or country messages show the exact unlock date.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Con dos pestañas abiertas, el sonido de fin de sesión suena una sola vez, aunque empezaras la sesión en la pestaña que no es la principal.',
          en: 'With two tabs open, the end-of-session sound now plays only once, even if you started the session in the tab that is not the main one.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'En el móvil (390 px) ya no se recortan los Pokémon de los extremos del equipo en la sesión, al reclamar, en el descanso ni en los resultados. El Polvo cabe en su tarjeta del menú lateral.',
          en: 'On phones (390 px) the outer team Pokémon are no longer cropped during the session, when claiming, on break or on the results screen. Dust now fits its card in the side rail.',
        },
      },
    ],
  },
  {
    version: '0.7.0',
    date: '2026-11-06',
    title: { es: 'Foco más claro, estadísticas y equipo', en: 'Clearer Focus, stats and team' },
    items: [
      {
        kind: 'improved',
        text: {
          es: 'El Foco ahora se entiende solo: 100% si reclamas a tiempo y 50% si tardas. El Aguante de cada Pokémon lo sube hasta un 10% más, y eso se nota en sus puntos y su EXP. Tus recompensas totales se mantienen.',
          en: 'Focus is now simple: 100% if you claim on time and 50% if you are late. Each Pokémon’s Grit raises it up to 10% more, which shows in its points and EXP. Your overall rewards stay the same.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'En la ficha de un Pokémon, la tarjeta de datos tiene dos pestañas: «Estadísticas» (lo que rinde ahora) e «IVs» (el valor exacto de 0 a 31 de cada estadística y cuánto suma hoy; no cambia nunca).',
          en: 'On a Pokémon’s detail screen, the data card has two tabs: “Stats” (how it performs now) and “IVs” (the exact 0–31 value of each stat and how much it adds today; it never changes).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Al pasar el ratón (o tocar) una estadística ves de dónde sale su número: tu especie y su nivel, la naturaleza y el IV. Ya no se muestran los nombres internos de las estadísticas.',
          en: 'Hover (or tap) a stat to see where its number comes from: your species and its level, the nature and the IV. The internal stat names are no longer shown.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Antes de evolucionar puedes ver cuánto subirá cada estadística («Ver cambios de estadísticas»). Algunas evoluciones bajan alguna estadística y se muestra en rojo.',
          en: 'Before evolving you can see how much each stat will change (“See stat changes”). Some evolutions lower a stat, and it shows in red.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'En Equipo, haz clic en cualquier Pokémon del equipo para ver sus datos en el panel de la derecha, sin ir a la Caja.',
          en: 'On the Team screen, click any team member to see its details in the right panel, without going to the Box.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Las etiquetas Daño, Pasiva y Activable de las técnicas ahora explican qué hacen al pasar el ratón (o al tocarlas).',
          en: 'The Damage, Passive and Activable labels on techniques now explain what they do when you hover (or tap) them.',
        },
      },
    ],
  },
  {
    version: '0.6.0',
    date: '2026-11-06',
    title: { es: 'Avisos que llegan aunque la pestaña duerma', en: 'Notices that arrive even if the tab sleeps' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'En Ajustes → Sesiones puedes activar «Avisos aunque la pestaña esté dormida o cerrada»: el servidor también te avisa cuando termina tu sesión, así no pierdes la ventana de 5 minutos si tu navegador duerme la pestaña mientras estudias en otra.',
          en: 'In Settings → Sessions you can turn on “Notices even when the tab is asleep or closed”: the server also tells you when your session ends, so you do not miss the 5-minute window if your browser puts the tab to sleep while you study in another one.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Los textos del Foco ya dicen cómo funciona de verdad (85 % si reclamas a tiempo, la mitad si tardas) y el Aguante explica cuánto Foco recupera.',
          en: 'The Focus texts now say how it really works (85% if you claim on time, half if you are late) and Grit explains how much Focus it recovers.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Con los avisos activados hay un botón «Enviar aviso de prueba» para comprobar que te llegan.',
          en: 'With the notices on there is a “Send a test notice” button to check that they reach you.',
        },
      },
    ],
  },
  {
    version: '0.5.0',
    date: '2026-11-06',
    title: { es: 'Habilidad nueva, cuenta y ajustes', en: 'New ability, account and fixes' },
    items: [
      {
        kind: 'improved',
        text: {
          es: 'Despiste (Swinub y Piloswine) ahora hace algo: el 15% de los contraataques de los salvajes falla contra cualquier miembro del equipo. No se acumula con Velo Arena ni Manto Níveo.',
          en: 'Oblivious (Swinub and Piloswine) now does something: 15% of wild counterattacks miss any team member. It does not stack with Sand Veil or Snow Cloak.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Tu nombre y tu país quedan bloqueados 30 días después de cambiarlos (el primer cambio es libre). El país decide en qué ranking apareces.',
          en: 'Your name and country are locked for 30 days after you change them (the first change is free). Your country decides which leaderboard you are on.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Modo anónimo: en Ajustes puedes aparecer como «Entrenador anónimo» en los rankings global y de país. Tus amigos siguen viendo tu nombre.',
          en: 'Anonymous mode: in Settings you can appear as “Anonymous trainer” in the global and country leaderboards. Your friends still see your name.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Si recargas la página durante una sesión, un botón «Toca para activar el sonido» te deja activar el aviso sonoro de fin (el navegador lo bloquea hasta que tocas la página).',
          en: 'If you reload the page during a session, a “Tap to turn sound on” button lets you enable the end-of-session sound (the browser blocks it until you tap the page).',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'El micrófono sigue analizando bien el sonido aunque cambies de pestaña mientras estudias.',
          en: 'The microphone keeps analysing sound correctly even if you switch tabs while you study.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'El rol de cada Pokémon tiene una etiqueta propia y una explicación (es de la especie, no su naturaleza), y la ficha avisa cuando su naturaleza va a favor o en contra de su rol.',
          en: 'Each Pokémon’s role has its own label and an explanation (it belongs to the species, not the nature), and the detail screen tells you when its nature works for or against its role.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Al cambiar de pantalla con el teclado, el foco pasa al contenido nuevo.',
          en: 'When you change screens with the keyboard, focus moves to the new content.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'El botón «Soltar» de la ficha de un Pokémon se confundía con el fondo: ahora es un botón rojo bien visible.',
          en: 'The “Release” button on a Pokémon’s detail screen blended into the background: it is now a clearly visible red button.',
        },
      },
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-06',
    title: { es: 'Novedades, versión y avisos', en: 'News, version and notices' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Esta página de novedades: aquí verás qué cambió en cada versión.',
          en: 'This news page: here you will see what changed in each version.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Etiqueta «Alfa» con la versión del juego, en el menú y al iniciar sesión.',
          en: 'An “Alpha” label with the game version, in the menu and on the sign-in screen.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Avisos de mantenimiento: un banner te dice desde qué día y hora hasta cuándo habrá mantenimiento, en tu zona horaria.',
          en: 'Maintenance notices: a banner tells you the day and time maintenance starts and ends, in your time zone.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Caja: ahora puedes buscar por nombre, filtrar por tipo y ordenar la lista; cada Pokémon muestra sus tipos y condiciones.',
          en: 'Box: you can now search by name, filter by type and sort the list; each Pokémon shows its types and conditions.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Con el equipo completo, el botón «Cambiar» sustituye a un miembro por otro Pokémon de la Caja.',
          en: 'With a full team, the “Swap” button replaces a member with another Pokémon from the Box.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'En la sesión de estudio, el botón de la música lleva la etiqueta «Música».',
          en: 'During a study session, the music button now has a “Music” label.',
        },
      },
    ],
  },
  {
    version: '0.3.0',
    date: '2026-11-05',
    title: { es: 'Sesiones con más profundidad', en: 'Deeper study sessions' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Reparto del daño: elige a qué salvaje ataca cada Pokémon de tu equipo, o deja el modo Auto.',
          en: 'Damage split: choose which wild Pokémon each member of your team attacks, or leave it on Auto.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Informe de la sesión: qué técnicas y habilidades se activaron y por qué aparecieron esos salvajes.',
          en: 'Session report: which moves and abilities fired and why those wild Pokémon showed up.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Sesiones de estudio en grupo con amigos. El bonus de tipo Hada crece con el tiempo que estudiáis juntos.',
          en: 'Group study sessions with friends. The Fairy-type bonus grows with the time you study together.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Guía de los 18 tipos, con cuándo se activa cada uno y un planificador «¿Y si empiezo a las…?».',
          en: 'A guide to the 18 types, with when each one is active and an “What if I start at…?” planner.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Micrófono opcional: mide el ruido en tu navegador (no se envía audio) y activa los tipos Volador y Psíquico. Incluye calibración.',
          en: 'Optional microphone: it measures noise in your browser (no audio is sent) and activates the Flying and Psychic types. Includes calibration.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Clima real con Open-Meteo, según tu ubicación aproximada o la ciudad que escribas.',
          en: 'Real weather from Open-Meteo, based on your approximate location or the city you type.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Botón para silenciar la música durante la sesión de estudio.',
          en: 'A button to mute the music during a study session.',
        },
      },
    ],
  },
  {
    version: '0.2.0',
    date: '2026-11-04',
    title: { es: 'Cuentas, amigos y rankings', en: 'Accounts, friends and leaderboards' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Cuentas con correo y contraseña: tu progreso se guarda en el servidor y lo tienes en cualquier dispositivo.',
          en: 'Accounts with email and password: your progress is saved on the server and follows you across devices.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Amigos: añádelos con su código y mira su nivel, liga y equipo.',
          en: 'Friends: add them with their code and see their level, league and team.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Rankings semanales y mensuales: global, de tu país y de tus amigos.',
          en: 'Weekly and monthly leaderboards: global, your country and your friends.',
        },
      },
      {
        kind: 'improved',
        text: {
          es: 'Solo puedes tener una sesión de estudio activa a la vez, aunque entres desde varios dispositivos.',
          en: 'You can only have one study session running at a time, even if you sign in on several devices.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Las cargas de estado ya no se gastan sobre un salvaje que ya tiene un estado.',
          en: 'Status charges are no longer wasted on a wild Pokémon that already has a status.',
        },
      },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-03',
    title: { es: 'Primer prototipo', en: 'First prototype' },
    items: [
      {
        kind: 'new',
        text: {
          es: 'Estudia con un temporizador: cada sesión trae oleadas de Pokémon salvajes que tu equipo debilita y tú capturas.',
          en: 'Study with a timer: each session brings waves of wild Pokémon that your team weakens and you capture.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Caja, equipo, Pokédex, ligas y misiones diarias, semanales y de Pokédex, con 56 especies del Pack 1.',
          en: 'Box, team, Pokédex, leagues and daily, weekly and Pokédex missions, with 56 species from Pack 1.',
        },
      },
      {
        kind: 'new',
        text: {
          es: 'Español e inglés, arte pixel, efectos de sonido y música generados en tu navegador.',
          en: 'Spanish and English, pixel art, and sound effects and music generated in your browser.',
        },
      },
      {
        kind: 'fixed',
        text: {
          es: 'Primera ronda de pruebas de calidad: 13 problemas de la interfaz corregidos.',
          en: 'First quality-assurance pass: 13 interface problems fixed.',
        },
      },
    ],
  },
]
