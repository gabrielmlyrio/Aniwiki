// Revisão editorial da premissa das 77 obras importadas. Não altera gêneros nem o cadastro original.
import { readFile, writeFile } from 'node:fs/promises';
const rows = [
  [1, 'Fullmetal_Alchemist:_Brotherhood', 'not-isekai', '', 'Aventura dos irmãos Elric no seu próprio mundo; não confundir Brotherhood com a continuidade de 2003.'],
  [2, 'Death_Note', 'not-isekai', '', 'Suspense sobrenatural no Japão; a presença de shinigamis não define isekai.'],
  [3, 'One_Piece', 'not-isekai', '', 'Aventura marítima de personagens nativos do cenário.'],
  [4, 'XxxHolic', 'not-isekai', '', 'Fantasia sobrenatural centrada em Watanuki e uma loja de desejos; dimensões não são a premissa de deslocamento central.'],
  [5, 'Cowboy_Bebop', 'not-isekai', '', 'Caçadores de recompensas no Sistema Solar; viagens espaciais não são transporte para outro mundo de fantasia.'],
  [6, 'Attack_on_Titan', 'not-isekai', '', 'Conflito dos habitantes do próprio mundo com titãs; não há protagonista vindo de outra realidade.'],
  [7, 'Monster_(manga)', 'not-isekai', '', 'Thriller policial de Tenma na Europa.'],
  [8, 'Erased_(manga)', 'not-isekai', 'Viagem no tempo', 'Satoru volta ao próprio passado, sem mudar de mundo.'],
  [9, 'Demon_Slayer:_Kimetsu_no_Yaiba', 'not-isekai', '', 'Caçada a demônios no Japão da era Taisho.'],
  [10, 'Berserk_(manga)', 'not-isekai', '', 'Fantasia sombria de Guts no mundo em que nasceu.'],
  [11, 'Rurouni_Kenshin', 'not-isekai', '', 'Aventura de um espadachim no Japão da era Meiji.'],
  [12, 'My_Hero_Academia', 'not-isekai', '', 'Sociedade de super-heróis e formação escolar no próprio mundo.'],
  [13, 'Gurren_Lagann', 'not-isekai', '', 'Simon sai do subterrâneo para a superfície e o espaço; continua no universo de origem.'],
  [14, 'Neon_Genesis_Evangelion', 'not-isekai', '', 'Mechas e catástrofes na Terra; não tem deslocamento isekai como premissa.'],
  [15, 'Dragon_Ball', 'not-isekai', '', 'Aventura e artes marciais; mundos espirituais e planetas fazem parte da cosmologia da série.'],
  [16, 'Dragon_Ball_Z', 'not-isekai', '', 'Batalhas na Terra e em outros planetas, não uma premissa isekai.'],
  [17, 'Code_Geass', 'not-isekai', '', 'História alternativa e conflito político no próprio mundo de Lelouch.'],
  [18, 'YuYu_Hakusho', 'not-isekai', '', 'Yusuke retorna à vida como detetive espiritual; arcos em reinos espirituais não tornam toda a obra isekai.'],
  [19, 'Hunter_×_Hunter', 'not-isekai', '', 'Aventura de Gon em seu mundo; Greed Island é um arco, não a classificação da obra inteira.'],
  [20, 'Parasyte', 'not-isekai', '', 'Horror de parasitas no Japão; Shinichi não é transportado a outro mundo.'],
  [21, 'Fairy_Tail', 'not-isekai', '', 'Fantasia de uma guilda nativa; o arco Edolas não define a premissa da série inteira.'],
  [22, 'Sword_Art_Online', 'related', 'Realidade virtual', 'Caso discutido: mundos de VRMMORPG. Alguns catálogos incluem em isekai; o filtro estrito mantém separado.'],
  [23, 'The_Seven_Deadly_Sins_(manga)', 'not-isekai', '', 'Fantasia de cavaleiros e reencarnações na própria cosmologia, sem origem terrestre externa.'],
  [24, 'That_Time_I_Got_Reincarnated_as_a_Slime', 'isekai', 'Reencarnação', 'Satoru morre no Japão e renasce como Rimuru em outro mundo.'],
  [25, 'Overlord_(novel_series)', 'isekai', 'Transporte', 'O jogador permanece como seu avatar e Nazarick é levado a um novo mundo.'],
  [26, 'Tokyo_Ghoul', 'not-isekai', '', 'Kaneki se transforma em meio-ghoul no próprio Japão.'],
  [27, 'Initial_D', 'not-isekai', '', 'Corridas de automóveis em estradas japonesas.'],
  [28, 'Blue_Exorcist', 'not-isekai', '', 'Exorcismo e mundos humano/demoníaco; a premissa de Rin é fantasia sobrenatural.'],
  [29, 'Baki_the_Grappler', 'not-isekai', '', 'Artes marciais e torneios de luta.'],
  [30, 'How_Not_to_Summon_a_Demon_Lord', 'isekai', 'Invocação', 'Takuma é invocado em um mundo com a aparência e os poderes de Diablo.'],
  [31, 'Jujutsu_Kaisen', 'not-isekai', '', 'Feiticeiros e maldições no Japão, sem deslocamento de mundo como premissa.'],
  [32, 'Redo_of_Healer', 'not-isekai', 'Viagem no tempo', 'Keyaru volta no tempo dentro de seu próprio mundo.'],
  [33, 'Darling_in_the_Franxx', 'not-isekai', '', 'Ficção científica pós-apocalíptica; viagens espaciais não são isekai.'],
  [34, 'Black_Clover', 'not-isekai', '', 'Asta e Yuno são nativos do mundo mágico da história.'],
  [35, 'The_Misfit_of_Demon_King_Academy', 'not-isekai', 'Reencarnação no mesmo mundo', 'Anos reencarna no futuro de seu próprio mundo, não vindo da Terra.'],
  [36, 'The_Devil_Is_a_Part-Timer!', 'isekai', 'Isekai reverso', 'Satan e Alciel deixam Ente Isla e chegam ao Japão moderno.'],
  [37, 'One-Punch_Man', 'not-isekai', '', 'Saitama atua como herói em sua própria Terra fictícia.'],
  [38, 'The_Irregular_at_Magic_High_School', 'not-isekai', '', 'Magia tecnológica e escola em uma Terra futura.'],
  [39, 'The_Ancient_Magus%27_Bride', 'not-isekai', '', 'Chise passa do Japão à Inglaterra e conhece a magia desse mundo.'],
  [40, 'Mob_Psycho_100', 'not-isekai', '', 'Poderes psíquicos e espíritos no cotidiano de Shigeo.'],
  [41, 'Bleach_(manga)', 'not-isekai', '', 'Fantasia sobrenatural entre reinos; Soul Society não muda a premissa central para isekai.'],
  [42, 'Gintama', 'not-isekai', '', 'Edo alternativo sob influência alienígena; não há transporte isekai do protagonista.'],
  [43, 'Magi:_The_Labyrinth_of_Magic', 'not-isekai', '', 'Fantasia de Aladdin e Alibaba; múltiplos mundos na cosmologia não bastam para classificar a série como isekai.'],
  [44, 'Vinland_Saga_(manga)', 'not-isekai', '', 'Ficção histórica viking e a jornada de Thorfinn.'],
  [45, 'Record_of_Ragnarok', 'not-isekai', '', 'Torneio entre deuses e representantes humanos; vida após a morte não é suficiente para isekai.'],
  [46, 'Kengan_Ashura', 'not-isekai', '', 'Combates empresariais e torneio de artes marciais.'],
  [47, 'Elfen_Lied', 'not-isekai', '', 'Horror de mutações e poderes telecinéticos no Japão.'],
  [48, 'Inuyasha', 'isekai', 'Portal temporal', 'Kagome atravessa um poço para o Japão feudal fantástico; inclusão ampla usada por catálogos e crítica especializada.'],
  [49, 'The_Faraway_Paladin', 'isekai', 'Reencarnação', 'Will conserva lembranças de uma vida anterior na Terra e cresce em outro mundo.'],
  [50, 'Wise_Man%27s_Grandchild', 'isekai', 'Reencarnação', 'Um japonês renasce como Shin em um mundo de magia.'],
  [51, 'Arifureta:_From_Commonplace_to_World%27s_Strongest', 'isekai', 'Invocação', 'Hajime e sua turma são levados a um mundo de fantasia.'],
  [52, 'Blood_Lad', 'related', 'Fantasia de portal', 'Fuyumi atravessa para o mundo demoníaco, mas a obra acompanha também o vampiro nativo Staz; caso de fronteira.'],
  [53, 'Drifters_(manga)', 'isekai', 'Transporte', 'Guerreiros históricos são enviados a outro mundo.'],
  [54, 'Tsukimichi:_Moonlit_Fantasy', 'isekai', 'Invocação', 'Makoto é enviado a outro mundo por uma deusa.'],
  [55, 'Mushoku_Tensei', 'isekai', 'Reencarnação', 'Um japonês renasce como Rudeus em um mundo de fantasia.'],
  [56, 'The_World%27s_Finest_Assassin_Gets_Reincarnated_in_Another_World_as_an_Aristocrat', 'isekai', 'Reencarnação', 'Um assassino da Terra renasce como Lugh em outro mundo.'],
  [57, 'The_Daily_Life_of_the_Immortal_King', 'not-isekai', '', 'Cultivação e vida escolar de Wang Ling em sua própria realidade.'],
  [58, 'Skeleton_Knight_in_Another_World', 'isekai', 'Transporte', 'Um jogador desperta em outro mundo como seu avatar esquelético.'],
  [59, 'Knight%27s_%26_Magic', 'isekai', 'Reencarnação', 'Um programador japonês renasce em um mundo com magia e robôs.'],
  [60, 'Ranking_of_Kings', 'not-isekai', '', 'Bojji é um príncipe nativo do mundo de fantasia.'],
  [61, 'Kemono_Jihen', 'not-isekai', '', 'Investigação de casos sobrenaturais no Japão.'],
  [62, 'The_King%27s_Avatar_(2017_web_series)', 'not-isekai', 'Jogos competitivos', 'Ye Xiu é um jogador profissional de esports; jogar Glory não o transporta fisicamente a outro mundo.'],
  [63, 'A_Certain_Magical_Index', 'not-isekai', '', 'Magia e ciência na Cidade Acadêmica, na Terra.'],
  [64, 'Plunderer_(manga)', 'not-isekai', 'Viagem no tempo', 'Fantasia pós-apocalíptica e deslocamento temporal; não uma origem em outro mundo.'],
  [65, 'Megalo_Box', 'not-isekai', '', 'Boxe com equipamentos em uma sociedade futurista.'],
  [66, 'Armed_Girl%27s_Machiavellism', 'not-isekai', '', 'Nomura muda de escola, não de mundo.'],
  [67, 'Suppose_a_Kid_from_the_Last_Dungeon_Boonies_Moved_to_a_Starter_Town', 'not-isekai', '', 'Lloyd deixa a vila natal para viver em outra cidade do mesmo mundo.'],
  [68, 'Assassination_Classroom', 'not-isekai', '', 'Uma turma precisa assassinar seu professor antes que a Terra seja destruída.'],
  [69, 'Akashic_Records_of_Bastard_Magic_Instructor', 'not-isekai', '', 'Professor e estudantes de uma academia de magia no próprio mundo.'],
  [70, 'Aesthetica_of_a_Rogue_Hero', 'isekai', 'Retorno / isekai reverso', 'Akatsuki volta de Alayzard com Miu; a premissa inclui a viagem e o retorno entre mundos.'],
  [71, 'Welcome_to_Demon_School!_Iruma-kun', 'isekai', 'Transporte', 'Iruma, um humano, é levado ao mundo dos demônios.'],
  [72, 'Problem_Children_Are_Coming_from_Another_World,_Aren%27t_They%3F', 'isekai', 'Invocação', 'Três jovens de realidades diferentes são convocados para Little Garden.'],
  [73, 'The_Rising_of_the_Shield_Hero', 'isekai', 'Invocação', 'Naofumi é convocado a outro mundo como o herói do escudo.'],
  [74, 'Dororo', 'not-isekai', '', 'Fantasia histórica de Hyakkimaru no Japão feudal.'],
  [75, 'The_Testament_of_Sister_New_Devil', 'not-isekai', '', 'Fantasia sobrenatural com demônios e heróis; visitas ao reino demoníaco não definem toda a obra como isekai.'],
  [76, 'The_8th_Son%3F_Are_You_Kidding_Me%3F', 'isekai', 'Reencarnação', 'Shingo desperta como Wendelin em outro mundo.'],
  [77, 'KonoSuba', 'isekai', 'Reencarnação / transporte', 'Kazuma morre e escolhe seguir para um mundo de fantasia.'],
];
const catalog = JSON.parse(await readFile('public/data/catalog.json', 'utf8')).animes;
const entries = rows.map(([number, slug, status, subtype, note]) => {
  const anime = catalog.find(a => a.imported?.number === number);
  if (!anime) throw new Error(`Anime ${number} não encontrado.`);
  const sources = [{ title: 'Sinopse e premissa da obra', url: 'https://en.wikipedia.org/wiki/' + slug }];
  if ([48,53].includes(number)) sources.push({ title: 'Crunchyroll: guia de isekai', url: 'https://www.crunchyroll.com/news/guides/2023/9/17/15-isekai-to-watch-if-youre-tired-of-isekai' });
  if (number === 70) sources.push({ title: 'The Encyclopedia of Science Fiction', url: 'https://sf-encyclopedia.com/entry/aesthetica_of_a_rogue_hero' });
  if (number === 71) sources.push({ title: 'Sinopse oficial na Crunchyroll', url: 'https://www.crunchyroll.com/series/G6NVG970Y/welcome-to-demon-school-iruma-kun' });
  if (number === 52) sources.push({ title: 'VIZ: sinopse oficial', url: 'https://www.viz.com/blood-lad' });
  if (number === 62) sources.push({ title: 'Tencent: apresentação oficial da série', url: 'https://www.youtube.com/watch?v=O-9D65trtXE' });
  if (number === 22) sources.push({ title: 'Netflix: classificação ampla de isekai', url: 'https://www.netflix.com/title/70302573' }, { title: 'Estudo: distinção entre mundo virtual e isekai estrito', url: 'https://www.jstage.jst.go.jp/article/jinbunxshakai/2/7/2_39/_pdf/-char/ja' });
  return { id: anime.id, title: anime.title, status, themes: [...(status === 'isekai' ? ['Isekai'] : []), ...(subtype ? [subtype] : [])], subtype: subtype || null, note, sources };
});
const result = { reviewedAt: '2026-12-13', criterion: 'Deslocamento, invocação ou reencarnação entre mundos como premissa central; inclui isekai reverso e o portal temporal de InuYasha. Fantasia nativa, reencarnação no mesmo mundo, viagens espaciais e arcos isolados em outras dimensões não bastam. SAO e Blood Lad ficam como casos relacionados, fora do filtro estrito.', entries };
await writeFile('public/data/theme-research.json', JSON.stringify(result, null, 2) + '\n');
const labels = { isekai: 'Sim', 'not-isekai': 'Não (critério adotado)', related: 'Relacionado / fronteira' };
const counts = Object.fromEntries(Object.keys(labels).map(key => [key, entries.filter(e => e.status === key).length]));
await writeFile('docs/09-pesquisa-isekai.md', '# Pesquisa dos 77 títulos: isekai\n\nRevisão: 13/12/2026.\n\n' + result.criterion + '\n\nOs gêneros já cadastrados foram preservados integralmente. Esta é uma classificação editorial baseada nas premissas consultadas, não uma taxonomia universal. Ausência na lista de isekai não foi usada sozinha como evidência negativa. Nenhuma obra foi marcada como assistida em nome de outros participantes.\n\n' + `Resultado: **${counts.isekai} isekai**, **${counts.related} relacionados/de fronteira**, **${counts['not-isekai']} fora do critério**.\n\n` + '| Título cadastrado | Isekai? | Motivo | Fontes |\n|---|---|---|---|\n' + entries.map(e => `| ${e.title} | ${labels[e.status]} | ${e.note} | ${e.sources.map((s,i) => `[${i+1}](${s.url})`).join(' ')} |`).join('\n') + '\n');
console.log(JSON.stringify({ total: entries.length, ...counts }));
