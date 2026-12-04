// I clienti leggendari: chiamano una volta sola per partita, vogliono una pizza sola e la pagano quanto
// vogliono loro (le regole sono in pizza.js, RULES.myths). `at` è dove si consegna (coordinate-tile),
// `stand` dove aspettano: la Sirena nel mare, accanto al molo. ['g', …] è Gennaro, ['c', …] il cliente.

export const MYTH_COLOR = '#4fd1c5';

export const MYTHS = {
  sirena: {
    name: 'Sirena Partenope',
    place: 'Porticciolo di Mergellina',
    district: 'Mergellina',
    at: [114.5, 98.5], // la punta del molo
    stand: [114.5, 100.3], // nell'acqua, davanti al molo
    look: { shirt: '#f2b8c6', trousers: '#2fb8a8', hair: '#e8a33a', skin: '#f0c9a8' },
    calls: ["Gennà, ccà abbascio, int' all'acqua!", "'A Marinara, Gennà!", "Ll'onne nun aspettano!"],
    phone: "«Pronto, Gennaro? Na Marinara, pe' piacere. T'aspetto 'o Porticciolo 'e Mergellina... int' 'o mare.»",
    hint: 'Una voce che canta. Porta la Marinara sulla punta del molo di Mergellina.',
    lines: [
      ['c', "Gennà! Ccà abbascio, int' all'acqua!"],
      ['g', 'Mamma mia... na sirena! Overamente?'],
      ['c', "So' Partenope. Napule è nata addò me so' fermata io: 'a città porta 'o nomme mio."],
      ['g', "E na sirena che se magna? 'O pesce?"],
      ['c', "Maje! Na Marinara: pummarola, aglio, uorigano. Comme 'a facevano 'e marinare quanno turnavano d''o mare."],
      ['g', 'Sette euro, signora sirena.'],
      ['c', "Te ne dongo vintisette: uno pe' ogni seculo ca Napule ha aspettato na pizza accussì."],
      ['g', "Vintisette secule... e 'a pizza è arrivata ancora calda!"],
      ['c', "Ricuordate 'e me, Gennà. Quanno te spuse, io ce stongo."],
    ],
  },
  virgilio: {
    name: 'Virgilio',
    place: 'Parco Vergiliano, Piedigrotta',
    district: 'Mergellina',
    at: [113.5, 86.5], // fra Mergellina e la salita del Vomero
    stand: [114.6, 86.6], // sul marciapiede, davanti al parco
    look: { shirt: '#f4f1ea', trousers: '#f4f1ea', hair: '#3f7d3a', skin: '#e0b48e' },
    calls: ["Gennaro! 'A Diavola!", 'Arma virumque cano... e pizza!', "Aggio fatto duemila anne 'e diunio!"],
    phone:
      '«Salve, Gennaro. Na Diavola, ben cotta, al Parco Vergiliano. Me chiammo Publio Virgilio Marone. Sì, proprio io.»',
    hint: 'Ritira la Diavola e portala al Parco Vergiliano, fra Mergellina e il Vomero.',
    lines: [
      ['c', "Salve, Gennaro. Publio Virgilio Marone. Napule m'ha guardato 'o sepolcro pe' duemila anne."],
      ['g', "Virgilio? Chillo d''a scola? E vulite na Diavola?"],
      ['c', "Na Diavola, sì. Aggio accumpagnato nu fiorentino pe' tutto ll'Inferno: 'e diavule 'e saccio bbuono."],
      ['g', 'Dante?'],
      [
        'c',
        "Proprio isso! M'ha miso int' 'a Commedia comme guida, ha venduto copie pe' settecient'anne... e a me manco nu sesterzio 'e diritti d'autore!",
      ],
      ['g', "E nun l'avite maje fatto causa?"],
      ['c', "A chi? Sta 'mParadiso cu Beatrice, e llà ncoppa 'e avvocati nun ce traseno."],
      ['c', "Tiene: seiciento sessantasei euro. Nu numero giusto pe' na Diavola."],
      ['g', "Grazie, maestro! Si Dante ve paga, 'a prossima v''a porto gratis."],
      ['c', "E nun te scurdà: quanno te spuse, 'o matrimonio t'o celebro io."],
    ],
  },
};
