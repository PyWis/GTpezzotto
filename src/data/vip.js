// I clienti speciali: napoletani che vogliono le pizze solo da Gennaro. Ognuno aspetta vicino a un
// monumento e chiede sempre 7 pizze. `at` è in coordinate-tile (un punto pedonale accanto al monumento).
// Ogni dialogo è una lista di battute: ['g', …] è Gennaro, ['c', …] è il cliente.
// `first` è il primo incontro, `again` le volte successive.
//
// La prima è sempre Lucia, la ragazza della Vespa: è una sola consegna, che fa parte della sua storia
// (vedi game/story.js), e dopo non chiama più. `afterShop`: chiamano solo quando Gennaro ha aperto la
// sua pizzeria. `ring`: Maestro Saverio, l'orefice, che chiama una volta sola e offre l'anello.

export const VIP_COLOR = '#ff6fd8';

/** Lucia, la ragazza della Vespa: lo stesso aspetto alla fontana, in Vespa e fuori dalla pizzeria. */
export const LUCIA_LOOK = { shirt: '#ff4f7b', trousers: '#2b2b3a', hair: '#4a2410', skin: '#e9bb98' };

export const VIP_CUSTOMERS = [
  {
    name: 'Lucia',
    place: "Fontana dell'Esedra, Mostra d'Oltremare",
    at: [62.5, 80.5],
    look: LUCIA_LOOK,
    call: "Gennà, ccà, vicino 'a fontana!",
    first: [
      ['c', 'Gennà! Finalmente. Sette pizze, e ancora fumano: bravo.'],
      ['g', "E tu chi si'? Comme saje 'o nomme mio?"],
      ['c', "Me chiammo Lucia. In città se parla 'e te, guagliò: ce stanno clienti ca vonno 'e pizze sulo 'a Gennaro."],
      ['g', 'Sulo io? E chi so’ sti clienti?'],
      [
        'c',
        "Gente 'e core, sparsa pe' tutta Napule: vicino 'e monumenti, 'e castelle, 'e piazze. Quanno chiammano, chiammano a te.",
      ],
      ['g', 'Quando hai bisogno di una pizza devi solo chiamarmi!'],
      ['c', "Nun te preoccupà, Gennà. Ce vedimmo ampresso... cchiù ampresso 'e chello ca pienze."],
    ],
  },
  {
    name: 'Gaetano',
    place: 'Maschio Angioino, Piazza Municipio',
    at: [202.5, 74.5],
    look: { shirt: '#7f8c8d', trousers: '#2c3e50', hair: '#c9c2b8', skin: '#d39c76' },
    call: "Uè, guagliò! Sotto 'o castello!",
    first: [
      ['c', "Uè, tu si' Gennaro? Lucia m'ha ditto ca si' 'o meglio."],
      ['g', 'Lucia esagera sempe. Sette pizze, don Gaetano.'],
      ['c', "Io facevo 'a guida ccà, 'o Maschio Angioino. Cinquant'anne a cuntà 'a storia 'e sti torre."],
      ['g', "E mo' chi 'a conta?"],
      ['c', "Mo' 'a conto 'e nipute, cu na pizza mmano. 'A storia se capisce meglio cu 'a panza chiena."],
      ['g', "Allora quanno vulite 'a storia calda, me chiammate."],
    ],
    again: [
      ['c', "Gennà, 'o saje ca dint' 'o castello ce steva nu coccodrillo?"],
      ['g', "Nu coccodrillo? Mo' me sfuttite."],
      ['c', "Se magnava 'e prigioniere, dice 'a leggenda. Io me magno 'a Margherita: è meglio."],
      ['g', "Si 'a pizza ce 'a purtavo io, pure 'o coccodrillo se faceva buono!"],
    ],
  },
  {
    name: 'Ciro',
    place: "Castel dell'Ovo, Borgo Marinari",
    at: [168.5, 97.5],
    look: { shirt: '#f2f0e8', trousers: '#2f6fb5', hair: '#1d140e', skin: '#b97f59' },
    call: "Gennà, 'o castello 'e l'uovo, ccà!",
    first: [
      ['c', "Gennà, ccà sotto ce sta l'uovo 'e Virgilio. Si se rompe, Napule cade."],
      ['g', "E vuje che facite, 'o guardate?"],
      ['c', "Faccio 'o pescatore. Ma cu sette pizze 'a guardia 'a facimmo meglio, io e 'e cumpagne d'a barca."],
      ['g', "Allora l'uovo sta al sicuro."],
      ['c', "Finché ce sta 'a pizza calda, Napule nun cade. Grazie, guagliò."],
    ],
    again: [
      ['c', 'Stammatina aggio pigliato sulo duje pesciulille.'],
      ['g', 'E stasera se magna pizza, Ciro!'],
      ['c', "Appunto. 'O mare dà, 'o mare leva... e Gennaro porta."],
    ],
  },
  {
    name: 'Aniello',
    place: 'Duomo di Napoli, Via Duomo',
    at: [219.5, 43.5],
    look: { shirt: '#222', trousers: '#222', hair: '#8a6a4a', skin: '#f0c9a8' },
    call: "Gennaro! Comme 'o Santo!",
    first: [
      ['c', "Gennaro! Comme 'o Santo! Nun è nu caso ca 'e pizze 'e porta tu."],
      ['g', "Don Aniè, io so' sulo nu fattorino."],
      ['c', "E San Gennaro era sulo nu vescovo. Po' guarda che è succieso."],
      ['g', "Speriamo ca pur'io faccio nu miracolo: arrivà sempe in tiempo."],
      ['c', "Già ce si' arrivato. Chisto è 'o miracolo."],
    ],
    again: [
      ['c', "Hanno ditto ca 'o sangue s'è sciolto. Annata bona, Gennà!"],
      ['g', "E 'a pizza è ancora calda. Annata bonissima!"],
      ['c', "Allora è doppio miracolo. Vaje, ca San Gennaro te prutegge 'a Vespa."],
    ],
  },
  {
    name: 'Pasquale',
    place: 'Stazione Centrale, Piazza Garibaldi',
    at: [249.5, 54.5],
    look: { shirt: '#2c3e50', trousers: '#2c3e50', hair: '#111', skin: '#d39c76' },
    call: "Sbriga, Gennà, 'o treno parte!",
    first: [
      ['c', "Gennà, sbriga, 'o treno mio parte fra diece minute!"],
      ['g', "Sette pizze pe' nu viaggio?"],
      ['c', "So' ferroviere. 'E porto 'e cullegghe 'e Milano: dicono ca 'a pizza vera nun esiste."],
      ['g', "E vuje 'e facite cagnà idea."],
      ['c', "Cu 'e pizze toje? Chille se trasferiscono a Napule! Grazie, guagliò."],
    ],
    again: [
      ['c', "Chille 'e Milano m'hanno scritto: vonno n'ata vota 'e pizze 'e Gennaro."],
      ['g', "Dicitece ca 'a Vespa fino a llà nun ce arriva!"],
      ['c', "E io 'e porto cu 'o treno. Tu portale a me, 'o riesto 'o faccio io."],
    ],
  },
  {
    name: 'Vincenzo',
    place: 'Galleria Umberto I',
    at: [188.5, 59.5],
    look: { shirt: '#9b59b6', trousers: '#222', hair: '#5a3a22', skin: '#e8b994' },
    call: 'PIZZAAA! Sentite che voce?',
    first: [
      ['c', "Gennà, sotto 'a cupola d'a Galleria 'a voce rimbomba. Siente: PIZZAAA!"],
      ['g', 'Don Vincè, ve sentono fino a Posillipo!'],
      ['c', "Faccio 'o tenore, guagliò. Stasera ce stanno 'e prove, e 'o coro senza pizza nun canta."],
      ['g', 'Allora sette pizze, sette note.'],
      ['c', "Bravo! Tu si' nu poeta. Mo' vattenne, primma ca te faccio cantà pure a te."],
    ],
    again: [
      ['c', "'O tenore senza pizza stona, Gennà. Ricordatello."],
      ['g', "E 'o fattorino senza Vespa nun arriva!"],
      ['c', "Allora simmo pari. Stasera 'O sole mio 'a dedico a te."],
    ],
  },
  {
    name: 'Salvatore',
    place: "Castel Sant'Elmo, Vomero",
    at: [158.5, 32.5],
    look: { shirt: '#3a9a5b', trousers: '#5a3a22', hair: '#c9c2b8', skin: '#b97f59' },
    call: "T'aggio visto da 'o castello!",
    first: [
      ['c', "Gennà, da ccà ncoppa se vede tutta Napule. E se vede pure 'a Vespa toja ca saglie."],
      ['g', "E comme m'avite visto?"],
      ['c', "Cu 'o cannocchiale. Faccio 'o custode 'e Sant'Elmo da trent'anne."],
      ['g', "Allora 'e pizze 'e putite guardà arrivà da luntano."],
      ['c', "Pe' chesto t'aggio chiammato: vulevo vedé chi corre cchiù 'e te. Nisciuno."],
    ],
    again: [
      ['c', "T'aggio cuntato 'e curve, Gennà: diciassette sulo pe' sagli."],
      ['g', 'E io nun aggio frenato manco a una.'],
      ['c', "Chesto nun l'aggio visto, eh. Nun l'aggio visto proprio."],
    ],
  },
  {
    name: 'Carmela',
    place: 'Museo Archeologico',
    at: [190.5, 15.5],
    look: { shirt: '#c25a3f', trousers: '#222', hair: '#1d140e', skin: '#e8b994' },
    call: "Gennà! Annanz' 'o museo!",
    first: [
      ['c', "Gennà, dint' 'o museo ce stanno 'e pitture 'e Pompei cu 'o pane e 'a frutta."],
      ['g', "E 'a pizza?"],
      ['c', "Duemila anne fa nun 'a tenevano, poverielle. Nuje sì: sette pe' tutt' 'e custodi d'o museo."],
      ['g', "Allora fra duemila anne mettono na foto mia vicino 'e statue."],
      ['c', "«Gennaro 'o fattorino, epoca d'a Vespa». Ce stai bbuono!"],
    ],
    again: [
      ['c', "Oggi è venuta na scolaresca: vulevano sapé comme se faceva 'a pizza a Pompei."],
      ['g', "E che l'avite ditto?"],
      ['c', "Ca a Pompei nun ce steva Gennaro. Pe' chesto è fernuta accussì."],
    ],
  },
  {
    name: 'Assunta',
    place: 'San Francesco di Paola, Piazza del Plebiscito',
    at: [172.5, 71.5],
    look: { shirt: '#e98aa8', trousers: '#7f8c8d', hair: '#c9c2b8', skin: '#f0c9a8' },
    call: "Gennà, vicino 'e cavalle!",
    first: [
      ['c', "Gennà, 'o saje 'o giuoco d'a piazza? Cammini cu ll'uocchie chiuse d'o palazzo fino 'e cavalle."],
      ['g', 'E nisciuno ce riesce.'],
      ['c', "Nisciuno! Io ce provo da quann'ero piccerella. Oggi cu 'e nipute, e sette pizze pe' premio."],
      ['g', 'E chi vence?'],
      ['c', "Chi vence se magna 'a pizza. Chi perde... se magna 'a pizza 'o stesso. Accussì simmo tutte cuntente."],
    ],
    again: [
      ['c', "Gennà, prova tu: ll'uocchie chiuse e cammina fino 'e statue."],
      ['g', "Assù, io ll'uocchie chiuse 'e tengo sulo quanno dormo. Pe' strada no!"],
      ['c', "Bravo guaglione. Pe' chesto 'e pizze arrivano sane."],
    ],
  },
  {
    name: 'Immacolata',
    place: 'Teatro San Carlo',
    at: [196.5, 64.5],
    look: { shirt: '#c8262b', trousers: '#222', hair: '#3b2416', skin: '#d39c76' },
    call: "Gennà, 'o sipario s'aiza!",
    first: [
      ['c', "Gennà, stasera ce sta 'a prima 'o San Carlo, e 'e ballerine nun hanno mangiato."],
      ['g', "Sette pizze pe' sette ballerine?"],
      ['c', "Io faccio 'a sarta d'o teatro. Doppo 'a pizza 'e costume nun s'abbuttonano cchiù... ma che ce vuò fà!"],
      ['g', "Dicitece ca 'a pizza fa abballà meglio."],
      ['c', "'O dico io e 'o dice pure 'o maestro. Grazie, Gennà!"],
    ],
    again: [
      ['c', "'O maestro ha ditto ca 'o primmo atto è venuto meglio grazie 'e pizze toje."],
      ['g', "Allora pe' 'o secondo atto 'e porto cchiù calde ancora."],
      ['c', 'Tiene, nu biglietto in loggione: quanno vuò, viene a sentì.'],
    ],
  },
  {
    name: 'Concetta',
    place: 'Città della Scienza, Bagnoli',
    at: [34.5, 88.5],
    look: { shirt: '#f2f0e8', trousers: '#6cb4ee', hair: '#5a3a22', skin: '#e8b994' },
    call: "Gennà, l'esperimento aspetta!",
    first: [
      ['c', "Gennà, sto facenno n'esperimento: quanto tiempo ce mette na pizza a se raffreddà?"],
      ['g', "E 'o risultato?"],
      ['c', "Cu l'ati fattorini, sette minute. Cu te nun 'o saccio: arriva sempe calda!"],
      ['g', "Allora l'esperimento è fallito."],
      ['c', "No, è riuscito: aggio scoperto 'a pizza a temperatura costante. Se chiamma Gennaro."],
    ],
    again: [
      ['c', "Nuovo esperimento, Gennà: velocità d'a Vespa diviso 'a famma d'e scienziati."],
      ['g', 'E che esce?'],
      ['c', "Esce sette pizze. Sempe sette. È na costante d'a natura!"],
    ],
  },
  {
    name: 'Nunzia',
    place: 'Fontana del Centro Direzionale',
    at: [281.5, 28.5],
    look: { shirt: '#2f6fb5', trousers: '#222', hair: '#111', skin: '#f0c9a8' },
    call: "Gennà, 'o capo aspetta!",
    first: [
      ['c', "Gennà, ccà ce stanno sulo grattacieli e riunioni. Ma 'o venerdì è sacro: pizza!"],
      ['g', "Sette pizze pe' l'ufficio?"],
      ['c', "Sette pe' mo'. Quanno 'o capo sape ca l'hai purtate tu, ne vò settanta."],
      ['g', "Allora chiammateme, ca 'a Vespa è pronta."],
      ['c', "E tu, quanno vuò nu posto cu l'aria condizionata, dimmello."],
      ['g', "Nunzia, l'aria io 'a tengo già: ncopp' 'a Vespa!"],
    ],
    again: [
      ['c', "'O capo ha firmato 'a delibera: 'a pizza 'e Gennaro è obbligatoria."],
      ['g', 'Cu timbro e firma?'],
      ['c', 'Cu timbro, firma e mozzarella. Grazie, Gennà!'],
    ],
  },
  // ---------------------------------------------------------------- dopo l'apertura della pizzeria
  {
    name: 'Rosaria',
    place: 'Villa Floridiana, Vomero',
    at: [146.5, 53.5],
    afterShop: true,
    look: { shirt: '#1f1f2a', trousers: '#1f1f2a', hair: '#b8b0a6', skin: '#f0c9a8' },
    call: "Gennà, 'a critica aspetta!",
    first: [
      ['c', "Gennà, scrivo 'e recensioni 'e pizzerie p'o giornale. M'hanno ditto ca mo' tiene na pizzeria toja."],
      ['g', "Sissignora! E 'e pizze 'e porto ancora io, ca so' 'o cchiù veloce."],
      ['c', "Sette pizze, sette assaggi. Si sulo una è fredda, scrivo ca si' nu fattorino e basta."],
      ['g', 'Assaggiate, assaggiate. Ancora fumano.'],
      ['c', "Mmm... Cinque stelle. E dicite a chella guagliona fora d'o locale ca 'e fiori int' 'a vetrina so' belle."],
      ['g', "Lucia? 'E fiori l'ha mise essa!"],
    ],
    again: [
      ['c', "Gennà, 'a recensione è asciuta: 'a gente fa 'a fila fora d'a pizzeria toja."],
      ['g', "E io 'e pizze 'e porto 'o stesso, ca 'a fila nun se magna!"],
      ['c', "Brava, brava. Mo' sette pizze pe' 'a redazione: chiste nun 'e recensisco, chiste 'e magno."],
    ],
  },
  {
    name: 'Totonno',
    place: 'Piazza del Gesù Nuovo',
    at: [186.5, 45.5],
    afterShop: true,
    look: { shirt: '#f4f1ea', trousers: '#f4f1ea', hair: '#e6e2da', skin: '#d39c76' },
    call: "Guagliò! 'O maestro te chiamma!",
    first: [
      ['c', "Guagliò, io aggio fatto 'o pizzaiolo sessant'anne, ccà int' 'e vicoli. Mo' famme assaggià 'a pizza toja."],
      ['g', "Maestro, è n'onore. Sette pizze d'a pizzeria mia."],
      ['c', "'O cornicione è buono. 'A mozzarella... pure. Chi t'ha 'mparato?"],
      ['g', "Aggio guardato 'e pizzaiuole pe' anne, ogni vota ca jevo a piglià 'e pizze."],
      ['c', "E se vede. Fattorino primma, padrone mo'. Accussì se fa a Napule."],
    ],
    again: [
      ['c', "Gennà, n'ato poco 'e sale int' 'a pasta, e simmo perfetti."],
      ['g', "Maestro, 'o dico subito 'o forno."],
      ['c', "E nun 'a fà maje aspettà, 'a pizza. 'A pizza aspetta sulo 'o fattorino bbuono: tu."],
    ],
  },
  {
    name: 'Raffaele',
    place: 'Molo Beverello',
    at: [204.5, 83.5],
    afterShop: true,
    look: { shirt: '#f2f0e8', trousers: '#1f2f4a', hair: '#2a2420', skin: '#b97f59' },
    call: "Gennà, l'aliscafo sta pe' partì!",
    first: [
      ['c', "Gennà, so' 'o comandante Raffaele, l'aliscafo pe' Capri. Partimmo fra cinche minute."],
      ['g', "Sette pizze pe' l'equipaggio, comandà?"],
      ['c', "Pe' l'equipaggio e pe' nu turista americano ca nun ha maje magnato na pizza vera."],
      ['g', "Allora dicitece ca chesta vene d'a pizzeria 'e Gennaro."],
      ['c', "Già 'o sape: a Napule se parla sulo d'a pizzeria toja. Vo' venì sulo pe' tte."],
    ],
    again: [
      ['c', "Gennà, a Capri 'e pizze toje arrivano ancora calde. Comme faje?"],
      ['g', "'A Vespa va comme l'aliscafo, comandà!"],
      ['c', "E allora 'a prossima vota t'aspetto a Ischia. Sette pizze, comme sempe."],
    ],
  },
  {
    name: 'Saverio',
    place: 'Borgo Orefici',
    at: [224.5, 77.5],
    afterShop: true,
    ring: true,
    look: { shirt: '#2c2c34', trousers: '#2c2c34', hair: '#e6e2da', skin: '#e0b48e' },
    call: "Gennà, 'a bottega 'e l'oro!",
    first: [
      [
        'c',
        "Gennà, so' Maestro Saverio: faccio l'orefice a Borgo Orefici da cinquant'anne. Sette pizze pe' 'a bottega.",
      ],
      ['g', "Maestro, 'e pizze so' ccà, cocente."],
      ['c', "M'hanno ditto ca tiene na guagliona fora d'a pizzeria. E ca tutta Napule te dice 'e t'a spusà."],
      ['g', "Eh... tutta Napule, sì. Ma ce vo' n'anello."],
      ['c', "E io tengo l'anello d'a principessa. Steva int' 'a cascia d'o Palazzo Reale... nun me spià comme."],
      ['c', "Pe' te, cinquemila euro. Nu centesimo 'e cchiù e fosse nu furto, nu centesimo 'e meno e fosse nu regalo."],
    ],
  },
];

/** What a special customer may add, one time in four, once only special customers call: «spusate!» */
export const MARRY_LINES = [
  [
    ['c', "Gennà, e chella bella guagliona fora d'a pizzeria? Quanno t'a spuse?"],
    ['g', 'Ce sto penzanno, ce sto penzanno...'],
  ],
  [
    ['c', 'Nu guaglione bravo comme a te ha da tené na mugliera. Spusate, Gennà!'],
    ['g', "Primma ce vo' l'anello!"],
  ],
  [
    ['c', "'A pizzeria va, 'e clienti ce stanno... Gennà, e 'o matrimonio?"],
    ['g', "Ma pecché tutta Napule me dice 'a stessa cosa?"],
  ],
  [
    ['c', "Lucia è na guagliona d'oro. Si nun t'a spuse tu, t'a spusa n'ato!"],
    ['g', "Nun sia maje! Mo' me movo."],
  ],
];
