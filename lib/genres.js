// Gives every book several genre / theme / mood tags ("Fantasy, Magic, Adventure, Coming-of-Age ...")
// so books are easy to find and the shop bot can match them to what a customer likes.
// Used when the server starts (books without genres), by the admin panel and by `npm run tag-genres`.

// Lowercase + simple Arabic spelling cleanup, so "الأطفال" and "الاطفال" match, and punctuation never matters
const norm = (text) =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Tags every book of a category gets (the first one is always kept)
const BASE = {
  'Arabic Books': ['Arabic', 'Arabic Literature'],
  Classics: ['Classics', 'Literary Fiction', 'Timeless'],
  'Young Adult': ['Young Adult', 'Teen', 'Coming-of-Age'],
  'Biography & Memoir': ['Biography', 'Memoir', 'True Story', 'Inspirational'],
  Business: ['Business', 'Economics', 'Non-Fiction'],
  'Science Fiction': ['Science Fiction', 'Futuristic', 'Imaginative'],
  Science: ['Science', 'Non-Fiction', 'Educational'],
  Fantasy: ['Fantasy', 'Magic', 'Adventure'],
  History: ['History', 'Non-Fiction', 'Educational'],
  Philosophy: ['Philosophy', 'Thought-Provoking', 'Non-Fiction'],
  'Historical Fiction': ['Historical Fiction', 'History', 'Drama'],
  Fiction: ['Fiction', 'Literary Fiction', 'Drama'],
  'Mystery & Thriller': ['Mystery', 'Thriller', 'Suspense', 'Page-Turner'],
  Romance: ['Romance', 'Love Story', 'Feel-Good'],
  'Self-Help': ['Self-Help', 'Self-Improvement', 'Motivational', 'Non-Fiction'],
  "Children's": ['Kids', 'Children', 'Family', 'Light Read'],
  Programming: ['Programming', 'Technology', 'Non-Fiction', 'Career'],
  Cybersecurity: ['Cybersecurity', 'Technology', 'Hacking', 'True Story'],
};

// Tags by author [pattern, tags]
const AUTHORS = [
  [/stephen king/, 'Horror,Suspense,Dark'],
  [/dan brown/, 'Conspiracy,Thriller,Page-Turner,Puzzle'],
  [/nicholas sparks/, 'Love Story,Tearjerker,Heartwarming'],
  [/agatha christie/, 'Whodunit,Detective,Classic Crime'],
  [/stieg larsson/, 'Crime,Dark,Detective,Nordic Noir'],
  [/john grisham/, 'Legal Thriller,Courtroom'],
  [/rowling/, 'Magic,Wizards,Friendship,Adventure'],
  [/tolkien/, 'Epic Fantasy,Classic Fantasy,Adventure'],
  [/martin/, ''],
  [/rick riordan/, 'Mythology,Adventure,Humor,Teen'],
  [/suzanne collins|veronica roth|dashner/, 'Dystopian,Action,Teen'],
  [/neil gaiman/, 'Dark Fantasy,Imaginative'],
  [/pratchett/, 'Humor,Satire'],
  [/roald dahl/, 'Humor,Whimsical,Kids'],
  [/seuss/, 'Picture Book,Rhyming,Bedtime Story'],
  [/orwell/, 'Dystopian,Political,Satire'],
  [/hosseini/, 'Emotional,Family Saga,Redemption'],
  [/john green/, 'Teen Romance,Emotional,Coming-of-Age'],
  [/stephenie meyer/, 'Vampires,Paranormal,Teen Romance'],
  [/cassandra clare/, 'Urban Fantasy,Paranormal,Teen'],
  [/kinsella/, 'Romantic Comedy,Humor,Chick Lit,Light Read'],
  [/gladwell/, 'Psychology,Society,Big Ideas'],
  [/erik larson/, 'Narrative Non-Fiction,True Story'],
  [/lemony snicket/, 'Dark Humor,Mystery'],
  [/picoult/, 'Family Drama,Moral Dilemma,Emotional'],
  [/asimov/, 'Classic Sci-Fi,Robots,Big Ideas'],
  [/mccullough/, 'American History,Narrative Non-Fiction'],
  [/laura hillenbrand/, 'True Story,Perseverance,Sports'],
  [/steinbeck|hemingway|twain|dickens|austen|bront/, 'Classic Literature'],
  [/dawkins|sagan|hawking|feynman/, 'Big Ideas,Popular Science'],
  [/احمد خالد توفيق/, 'Horror,Thriller,Dystopian,Egyptian,Page-Turner'],
  [/نجيب محفوظ/, 'Egyptian,Classics,Social Realism,Nobel Prize,Drama'],
  [/احلام مستغانمي/, 'Romance,Poetic,Emotional,Drama'],
  [/احمد مراد/, 'Thriller,Crime,Mystery,Egyptian,Page-Turner'],
  [/علاء الاسواني/, 'Egyptian,Social Issues,Drama,Politics'],
  [/محمد صادق/, 'Romance,Youth,Light Read,Egyptian'],
  [/يوسف زيدان/, 'Historical,Philosophical,Mystery'],
  [/حسن الجندي/, 'Horror,Thriller,Egyptian'],
  [/النشمي|خوله حمدي|منى المرشود|نور عبدالمجيد|حبيبتي بكماء|محمد السالم/, 'Romance,Emotional,Drama'],
  [/غسان كنفاني/, 'Palestine,Political,Social Issues,Classics'],
  [/رضوى عاشور/, 'Historical,Epic,Family Saga'],
  [/عمر طاهر|احمد حلمي|عمرو سلامه/, 'Humor,Satire,Light Read,Egyptian'],
  [/صلاح جاهين/, 'Poetry,Philosophical,Humor,Egyptian'],
  [/العريفي|المباركفوري|سلطان/, 'Islamic,Religion,Spiritual'],
].map(([re, tags]) => [re, tags ? tags.split(',') : []]);

// Tags for the well-known books [title start, tags]. A key ending in $ must match the whole title.
const BOOKS = `
harry potter=Magic,Wizards,Friendship,Adventure,Coming-of-Age,Kids
the hobbit=Epic Fantasy,Adventure,Dragons,Classic Fantasy
the fellowship of the ring=Epic Fantasy,Adventure,Classic Fantasy,War
a game of thrones=Epic Fantasy,Political Intrigue,Dark,War
a clash of kings=Epic Fantasy,Political Intrigue,Dark,War
the name of the wind=Epic Fantasy,Magic,Coming-of-Age
the lion the witch=Kids,Adventure,Classic Fantasy,Family
the chronicles of narnia=Kids,Adventure,Classic Fantasy,Family
eragon=Dragons,Epic Fantasy,Adventure,Teen
the lightning thief=Mythology,Adventure,Humor,Teen
the sea of monsters=Mythology,Adventure,Humor,Teen
the golden compass=Adventure,Teen,Parallel Worlds
coraline=Dark Fantasy,Spooky,Kids
american gods=Mythology,Dark Fantasy,Road Trip
good omens=Humor,Comedy,Apocalypse
the night circus=Magic,Romance,Atmospheric
a wrinkle in time=Science Fiction,Kids,Adventure,Family
artemis fowl=Adventure,Humor,Teen,Heist
graceling=Romance,Adventure,Strong Heroine,Teen
ella enchanted=Fairy Tale,Romance,Humor,Kids
interview with the vampire=Vampires,Paranormal,Supernatural,Dark,Gothic
dead until dark=Vampires,Paranormal Romance,Mystery,Humor
city of bones=Urban Fantasy,Paranormal,Teen,Adventure
city of glass=Urban Fantasy,Paranormal,Teen,Adventure
wicked=Fairy Tale Retelling,Political,Dark
inkheart=Books About Books,Adventure,Kids,Teen
the princess bride=Romance,Humor,Adventure,Fairy Tale
miss peregrine=Spooky,Time Travel,Teen,Mystery
throne of glass=Romance,Assassin,Strong Heroine,Teen
beautiful creatures=Paranormal,Supernatural,Teen,Romance
hush hush=Paranormal,Supernatural,Teen,Romance
fallen=Paranormal,Supernatural,Teen,Romance
marked=Paranormal,Vampires,Teen,Romance
shiver=Paranormal,Werewolves,Teen,Romance
twilight=Vampires,Paranormal Romance,Supernatural,Teen
new moon=Vampires,Paranormal Romance,Supernatural,Teen
dune=Epic,Space,Political Intrigue,Adventure,Science Fiction,Classic Sci-Fi
1984=Dystopian,Political,Thought-Provoking,Surveillance
brave new world=Dystopian,Thought-Provoking,Society
the handmaid s tale=Dystopian,Feminism,Political,Thought-Provoking
the giver=Dystopian,Society,Teen,Thought-Provoking
a clockwork orange=Dystopian,Dark,Violence,Controversial
the hunger games=Dystopian,Survival,Action,Teen,Page-Turner
catching fire=Dystopian,Survival,Action,Teen,Page-Turner
the maze runner=Dystopian,Survival,Mystery,Teen,Action,Page-Turner
the scorch trials=Dystopian,Survival,Mystery,Teen,Action,Page-Turner
divergent=Dystopian,Teen,Romance,Action
insurgent=Dystopian,Teen,Romance,Action
legend=Dystopian,Teen,Romance,Action
uglies=Dystopian,Teen,Society,Action
matched=Dystopian,Teen,Romance
the selection=Dystopian,Teen,Romance,Competition
cinder=Fairy Tale Retelling,Cyberpunk,Teen,Romance
ender s game=Military,Space,Strategy,Coming-of-Age
foundation=Classic Sci-Fi,Space,Big Ideas,Political Intrigue
the martian=Space,Survival,Humor,Science,Page-Turner
ready player one=Gaming,Adventure,Dystopian,Fast-Paced
neuromancer=Cyberpunk,Hackers,Classic Sci-Fi,Dark
the road=Post-Apocalyptic,Survival,Dark,Emotional
world war z=Zombies,Post-Apocalyptic,Horror,Thriller
flowers for algernon=Emotional,Thought-Provoking,Classic Sci-Fi,Tearjerker
never let me go=Dystopian,Emotional,Thought-Provoking,Mind-Bending
the time machine=Time Travel,Classic Sci-Fi,Adventure
the hitchhiker s guide=Humor,Space,Comedy,Light Read,Classic Sci-Fi
the time traveler s wife=Time Travel,Romance,Love Story,Emotional
slaughterhouse five=Anti-War,Satire,Time Travel,Dark Humor
the da vinci code=Conspiracy,Puzzle,Thriller,Page-Turner,Religion
angels demons=Conspiracy,Puzzle,Thriller,Page-Turner,Religion
the girl with the dragon tattoo=Crime,Dark,Detective,Nordic Noir
the girl who played with fire=Crime,Dark,Detective,Nordic Noir
gone girl=Psychological Thriller,Twisty,Dark,Mind-Bending
the girl on the train=Psychological Thriller,Twisty,Domestic Suspense
big little lies=Domestic Suspense,Drama,Mystery,Friendship
and then there were none=Whodunit,Classic Crime,Detective,Suspense
the silence of the lambs=Serial Killer,Psychological Thriller,Horror,Dark
the bourne identity=Spy,Espionage,Action,Fast-Paced
the firm=Legal Thriller,Courtroom,Drama
a time to kill=Legal Thriller,Courtroom,Drama,Social Issues
one for the money=Humor,Crime,Detective,Light Read
along came a spider=Crime,Detective,Serial Killer,Fast-Paced
the stand=Horror,Post-Apocalyptic,Epic,Supernatural
the shining=Horror,Supernatural,Classic Horror,Spooky
the curious incident=Mystery,Heartwarming,Quirky,Coming-of-Age
the lovely bones=Emotional,Mystery,Family,Supernatural
frankenstein=Gothic,Horror,Classic Horror,Monsters
dracula=Gothic,Horror,Classic Horror,Vampires
pride and prejudice=Romance,Period Drama,Love Story,Witty
sense and sensibility=Romance,Period Drama,Love Story,Sisters
jane eyre=Romance,Gothic,Period Drama,Strong Heroine
wuthering heights=Gothic,Tragic Romance,Dark,Period Drama
the notebook=Tearjerker,Love Story,Emotional,Romance
a walk to remember=Tearjerker,Love Story,Emotional,Teen Romance
me before you=Tearjerker,Love Story,Emotional,Contemporary Romance
the fault in our stars=Tearjerker,Teen Romance,Emotional,Coming-of-Age
if i stay=Tearjerker,Teen Romance,Emotional,Music
bridget jones=Romantic Comedy,Humor,Chick Lit,Light Read
confessions of a shopaholic=Romantic Comedy,Humor,Chick Lit,Light Read
can you keep a secret=Romantic Comedy,Humor,Chick Lit,Light Read
the devil wears prada=Chick Lit,Humor,Fashion,Career
the nanny diaries=Chick Lit,Humor,Family,Light Read
beautiful disaster=Steamy Romance,Contemporary Romance,Drama,New Adult
fifty shades of grey=Steamy Romance,Contemporary Romance,Erotic,Controversial
outlander=Historical Romance,Time Travel,Adventure,Epic
love in the time of cholera=Love Story,Magical Realism,Literary Fiction,Epic
the great gatsby=Tragic,Jazz Age,Love Story,American Classics
to kill a mockingbird=Social Issues,Courtroom,Coming-of-Age,Racism
the kite runner=Emotional,Family Saga,Redemption,Tearjerker
a thousand splendid suns=Emotional,Family Saga,Tearjerker,Women
the book thief=WWII,Emotional,Coming-of-Age,Tearjerker,Books About Books
the boy in the striped pajamas=WWII,Holocaust,Emotional,Tearjerker
the alchemist=Spiritual,Adventure,Inspirational,Philosophical,Short Read
the little prince=Fable,Philosophical,Kids,Heartwarming,Short Read
the catcher in the rye=Coming-of-Age,Teen,Rebellion
lord of the flies=Survival,Dark,Allegory,Society
animal farm=Satire,Political,Dystopian,Allegory,Short Read
of mice and men=Social Issues,Great Depression,Friendship,Short Read
the grapes of wrath=Social Issues,Great Depression,Family,Epic
the old man and the sea=Adventure,Philosophical,Short Read
crime and punishment=Psychological,Russian Classics,Crime,Philosophical,Dark
anna karenina=Russian Classics,Romance,Tragic,Epic
the metamorphosis=Surreal,Absurd,Philosophical,Short Read
the stranger=Existential,Philosophical,Short Read
nausea=Existential,Philosophical,Dark
catch 22=Satire,War,Dark Humor,Anti-War
one flew over the cuckoo s nest=Rebellion,Psychological,Drama
the bell jar=Psychological,Emotional,Coming-of-Age
the picture of dorian gray=Gothic,Philosophical,Dark
great expectations=Coming-of-Age,Victorian,Drama
the count of monte cristo=Revenge,Adventure,Epic,Prison Escape
les miserables=Epic,French Classics,Social Issues,Redemption
moby dick=Epic,Adventure,Sea
the odyssey=Epic,Mythology,Adventure,Greek
little women=Family,Coming-of-Age,Heartwarming,Sisters
anne of green gables=Heartwarming,Coming-of-Age,Kids,Friendship
the secret garden=Kids,Heartwarming,Nature,Friendship
a tree grows in brooklyn=Coming-of-Age,Family,Heartwarming,Poverty
alice s adventures=Whimsical,Fantasy,Kids,Surreal
the adventures of tom sawyer=Adventure,Humor,Coming-of-Age,Kids
the adventures of huckleberry finn=Adventure,Humor,Social Issues,American Classics
gone with the wind=Historical Romance,Epic,Civil War,Drama
the sun also rises=Lost Generation,Drama,Romance
in cold blood=True Crime,Dark,Non-Fiction,Murder
night$=Holocaust,WWII,Memoir,Emotional,Short Read
the diary of a young girl=WWII,Holocaust,Memoir,True Story,Emotional
schindler s list=WWII,Holocaust,True Story,Biography
fight club=Dark Humor,Psychological,Satire,Mind-Bending
the perks of being a wallflower=Coming-of-Age,Teen,Emotional,Friendship
the outsiders=Coming-of-Age,Teen,Friendship,Social Issues
thirteen reasons why=Teen,Emotional,Social Issues,Dark
speak=Teen,Emotional,Social Issues,Realistic Fiction
looking for alaska=Teen Romance,Coming-of-Age,Emotional,Friendship
fangirl=Teen Romance,Coming-of-Age,Humor,Contemporary
holes=Adventure,Mystery,Humor,Friendship,Kids
matilda=Humor,Whimsical,Kids,Family
charlie and the chocolate factory=Humor,Whimsical,Kids,Adventure
charlotte s web=Friendship,Heartwarming,Kids,Animals
bridge to terabithia=Friendship,Emotional,Tearjerker,Kids
the giving tree=Picture Book,Kids,Bedtime Story,Heartwarming
where the sidewalk ends=Poetry,Humor,Kids,Rhyming
the very hungry caterpillar=Picture Book,Kids,Bedtime Story,Counting
green eggs and ham=Picture Book,Kids,Rhyming,Humor
the cat in the hat=Picture Book,Kids,Rhyming,Humor
the bad beginning=Dark Humor,Mystery,Kids,Adventure
number the stars=WWII,Kids,Courage,Friendship
room=Emotional,Survival,Psychological,Drama
the help=Social Issues,Civil Rights,Friendship,Emotional
the color purple=Social Issues,Emotional,Family Saga,Women
the joy luck club=Family Saga,Culture,Mothers and Daughters,Emotional
memoirs of a geisha=Japan,Romance,Culture,Drama
water for elephants=Romance,Circus,Drama
the art of racing in the rain=Heartwarming,Dogs,Tearjerker,Emotional
the goldfinch=Art,Coming-of-Age,Epic,Drama
watchmen=Graphic Novel,Superhero,Dark,Mystery
understanding comics=Art,Comics,Creativity,Non-Fiction
the shack=Spiritual,Faith,Emotional,Healing
the memory keeper s daughter=Family Drama,Emotional,Secrets
extremely loud=Emotional,Quirky,Family,Literary Fiction
the poisonwood bible=Family Saga,Africa,Social Issues,Literary Fiction
middlesex=Family Saga,Identity,Epic,Coming-of-Age
the scarlet letter=Historical,Moral Dilemma,Drama
atlas shrugged=Philosophical,Politics,Economics,Epic
divine secrets=Friendship,Family,Heartwarming,Southern
me talk pretty=Humor,Essays,Memoir,Light Read
lolita=Dark,Controversial,Psychological
my sister s keeper=Family Drama,Moral Dilemma,Tearjerker
sapiens=History,Big Ideas,Anthropology,Thought-Provoking
guns germs and steel=History,Anthropology,Big Ideas
a short history of nearly everything=Science,Popular Science,Educational,Big Ideas
a brief history of time=Physics,Space,Popular Science,Big Ideas
cosmos=Space,Physics,Popular Science,Big Ideas
the selfish gene=Biology,Evolution,Popular Science,Big Ideas
the origin of species=Biology,Evolution,Classics,Big Ideas
the god delusion=Atheism,Religion Debate,Big Ideas,Controversial
god is not great=Atheism,Religion Debate,Controversial,Big Ideas
what if=Humor,Popular Science,Light Read,Educational
surely you re joking=Physics,Memoir,Humor,Popular Science
freakonomics=Economics,Psychology,Big Ideas,Quirky
superfreakonomics=Economics,Psychology,Big Ideas,Quirky
predictably irrational=Economics,Psychology,Big Ideas
thinking fast and slow=Psychology,Big Ideas,Decision Making
the immortal life of henrietta lacks=Medicine,True Story,Ethics,Narrative Non-Fiction
stiff=Medicine,Humor,Educational,Quirky
in defense of food=Food,Health,Nature,Educational
the omnivore s dilemma=Food,Health,Nature,Educational
fast food nation=Food,Society,Investigative,Educational
eating animals=Food,Ethics,Philosophical,Memoir
lean in=Career,Leadership,Women,Workplace
the 4 hour workweek=Entrepreneurship,Productivity,Lifestyle,Money
zero to one=Entrepreneurship,Startups,Innovation,Technology
the lean startup=Entrepreneurship,Startups,Innovation,Productivity
rework=Entrepreneurship,Startups,Productivity,Career
the one minute manager=Leadership,Management,Career,Short Read
who moved my cheese=Change,Career,Short Read,Fable
the 7 habits=Habits,Productivity,Leadership,Classics
the power of habit=Habits,Productivity,Psychology
how to win friends=Communication,Relationships,Psychology,Classics
quiet=Psychology,Introverts,Society
outliers=Psychology,Success,Society,Big Ideas
the tipping point=Psychology,Society,Marketing,Big Ideas
man s search for meaning=Psychology,Holocaust,Philosophical,Inspirational,Short Read
meditations=Stoicism,Philosophy,Classics,Wisdom
the republic=Politics,Philosophy,Classics,Ancient Greece
the art of war=Strategy,Philosophy,Classics,Leadership,Short Read
the communist manifesto=Politics,Economics,Classics,Short Read
siddhartha=Spiritual,Philosophical,Self-Discovery,Short Read
the tao of pooh=Spiritual,Philosophical,Light Read,Wisdom
jonathan livingston seagull=Fable,Inspirational,Philosophical,Short Read
zen and the art=Philosophical,Road Trip,Spiritual,Thought-Provoking
we should all be feminists=Feminism,Social Issues,Essays,Short Read
ways of seeing=Art,Essays,Culture,Short Read
concerning the spiritual in art=Art,Spiritual,Creativity
steve jobs=Biography,Technology,Innovation,Leadership,Business
wild=Travel,Adventure,Nature,Self-Discovery,Memoir
into the wild=Travel,Adventure,Nature,True Story,Survival
into thin air=Adventure,Survival,Nature,True Story
eat pray love=Travel,Self-Discovery,Spiritual,Memoir
under the tuscan sun=Travel,Food,Memoir,Heartwarming
unbroken=True Story,WWII,Survival,Perseverance,Inspirational
seabiscuit=True Story,Sports,Perseverance,Inspirational
the boys in the boat=True Story,Sports,Perseverance,Inspirational
the pragmatic programmer=Software,Best Practices,Career,Coding
ghost in the wires=Hacking,Cybersecurity,True Story,Memoir,Technology
the story of art=Art,History,Culture,Educational
the art book=Art,Painting,Culture,Educational
john adams=American History,Biography,Politics,Narrative Non-Fiction
1776=American History,War,Politics,Narrative Non-Fiction
team of rivals=American History,Biography,Politics,Leadership
a people s history=American History,Politics,Social Issues,Non-Fiction
the devil in the white city=True Crime,Narrative Non-Fiction,Murder,History
in the garden of beasts=WWII,Narrative Non-Fiction,Politics,True Story
bossypants=Humor,Memoir,Comedy,Light Read
yes please=Humor,Memoir,Comedy,Light Read
is everyone hanging out=Humor,Memoir,Comedy,Light Read
angela s ashes=Memoir,Poverty,Emotional,Family
the glass castle=Memoir,Family,Emotional,Resilience
running with scissors=Memoir,Dark Humor,Family
i know why the caged bird sings=Memoir,Social Issues,Resilience,Women
tuesdays with morrie=Memoir,Life Lessons,Heartwarming,Tearjerker,Short Read
marley and me=Memoir,Dogs,Humor,Heartwarming,Tearjerker
three cups of tea=Memoir,Humanitarian,Inspirational,True Story
the sisterhood of the traveling pants=Friendship,Summer,Teen,Heartwarming
atonement=WWII,Tragic,Love Story,Literary Fiction
the other boleyn girl=Historical Romance,Royalty,Political Intrigue,Tudor
the purpose driven life=Faith,Spiritual,Christian,Inspirational
watership down=Adventure,Animals,Epic,Allegory
a child called it=Memoir,Survival,Emotional,Dark
one hundred years of solitude=Magical Realism,Family Saga,Epic,Latin American
where the wild things are=Picture Book,Kids,Bedtime Story,Imaginative
a tale of two cities=Historical,French Revolution,Drama,Victorian
rich dad poor dad=Money,Investing,Entrepreneurship,Financial Freedom
alice in wonderland=Whimsical,Fantasy,Kids,Surreal
eleanor park=Teen Romance,Coming-of-Age,Emotional,Music
dark places=Psychological Thriller,Dark,Twisty,Crime
romeo and juliet=Tragic Romance,Plays,Love Story,Shakespeare
hamlet=Plays,Tragedy,Shakespeare,Revenge
moneyball=Sports,Business,Statistics,Underdog
the hot zone=Medicine,True Story,Thriller,Science
the guernsey literary=WWII,Epistolary,Heartwarming,Books About Books
الطنطوريه=Palestine,Historical,Family Saga,Emotional
حوار مع صديقي الملحد=Religion,Islamic,Philosophical,Debate
the secret life of bees=Coming-of-Age,Southern,Heartwarming,Civil Rights
the new drawing on the right side=Art,Creativity,Drawing,Educational
fifty shades darker=Steamy Romance,Contemporary Romance,Erotic
something borrowed=Romantic Comedy,Friendship,Chick Lit,Light Read
girl with a pearl earring=Art,Historical Fiction,Romance,Dutch Golden Age
2 ضباط=Crime,Police,Egyptian,Drama
men are from mars=Relationships,Communication,Psychology
the world is flat=Globalization,Economics,Technology,Society
انت لي=Romance,Emotional,Drama
all the light we cannot see=WWII,Emotional,Epic,Coming-of-Age
sarah s key=WWII,Holocaust,Emotional,Mystery
the secret=Law of Attraction,Positive Thinking,Spiritual
المانيفستو=Youth,Satire,Social Issues,Egyptian
the pillars of the earth=Epic,Medieval,Drama,Cathedral
snow flower and the secret fan=Friendship,China,Women,Emotional
صانع الظلام=Mystery,Thriller,Dark
المرحوم=Drama,Egyptian,Social Issues
the red tent=Biblical,Women,Family Saga,Ancient
حوجن=Egyptian,Social Issues,Drama
الحرافيش=Epic,Saga,Egyptian,Classics,Drama
اولاد حارتنا=Religion,Philosophical,Allegory,Controversial,Egyptian
يوتوبيا=Dystopian,Science Fiction,Social Issues,Egyptian,Thriller
1919=Historical,Thriller,Mystery,Egyptian
الفيل الازرق=Psychological,Thriller,Horror,Mystery,Dark,Egyptian
شيكاجو=Social Issues,Drama,Politics,Egyptian
ذاكره الجسد=Romance,Poetic,Drama,Algerian
هيبتا=Romance,Self-Discovery,Philosophical,Youth
ساق البامبو=Identity,Drama,Culture,Social Issues
ثلاثيه غرناطه=Historical,Epic,Family Saga,Andalusia
رجال في الشمس=Palestine,Social Issues,Political,Short Read
الرحيق المختوم=Islamic,Biography,History,Religion,Seerah
بيكاسو وستاربكس=Self-Improvement,Youth,Essays,Light Read
رباعيات صلاح جاهين=Poetry,Philosophical,Humor,Egyptian
ظل الافعي=Historical,Mystery,Philosophical
محال=Historical,Mystery,Philosophical
قمر علي سمرقند=Historical,Adventure,Epic,Drama
نادي السيارات=Social Issues,Egyptian,Drama,Politics
باب الخروج=Historical Fiction,Egyptian,Drama,Philosophical
الجزار=Horror,Thriller,Egyptian,Crime
`;
const BOOK_RULES = BOOKS.trim().split('\n').filter((l) => l.includes('=') && !l.endsWith('=')).map((line) => {
  const [key, tags] = line.split('=');
  return [norm(key.replace('$', '')), key.endsWith('$'), tags.split(',')];
});

// A few title words that always say something
const TITLE_RULES = [
  [/\b(war|battle|soldier|holocaust|nazi|hitler)\b/, ['War']],
  [/\b(murder|killer|detective|crime)\b/, ['Crime']],
  [/\b(ghost|haunted|haunting|vampire|zombie|demon)\b/, ['Supernatural']],
  [/\b(love|kiss|wedding|bride)\b/, ['Love Story']],
  [/\b(history|historical)\b/, ['History']],
  [/\b(space|galaxy|planet|robot)\b/, ['Space']],
  [/\b(magic|wizard|witch|dragon)\b/, ['Magic']],
  [/\b(spy|agent)\b/, ['Spy']],
  [/\b(art|painting)\b/, ['Art']],
  [/\b(money|rich|wealth)\b/, ['Money']],
];

const unique = (list) => {
  const seen = new Set();
  return list.filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
};

// -> an array like ['Fantasy', 'Magic', 'Adventure', ...] (at most 9 tags)
function tagBook(book) {
  const title = norm(String(book.title || '').split(/[:(]/)[0]);
  const author = norm(book.author);
  const base = BASE[book.category] || [book.category];

  const known = BOOK_RULES.find(([key, exact]) => (exact ? title === key : title === key || title.startsWith(key + ' ')));
  const own = known ? known[2] : [];
  const byAuthor = AUTHORS.filter(([re]) => re.test(author)).flatMap(([, tags]) => tags);
  const byTitle = TITLE_RULES.filter(([re]) => re.test(title)).flatMap(([, tags]) => tags);

  return unique([...own.slice(0, 6), base[0], ...byAuthor, ...byTitle, ...own.slice(6), ...base.slice(1)]).slice(0, 9);
}

// "fantasy, Magic ,adventure" -> ['Fantasy', 'Magic', 'Adventure']  (what the admin types)
function cleanGenres(text) {
  return unique(
    String(text || '')
      .split(/[,،;\n]/)
      .map((t) => t.trim().replace(/\s+/g, ' ').slice(0, 30))
      .map((t) => (/[a-z]/.test(t) ? t.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : t))
  ).slice(0, 12);
}

module.exports = { norm, tagBook, cleanGenres };
