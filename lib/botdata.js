// Words the shop bot understands. Everything here can be edited and extended freely.
const { norm } = require('./genres');

// What customers say -> the tags to look for  [tags, words...]
const TOPICS = `
Fantasy,Magic|fantasy,magic,magical,wizard,wizards,witch,fairy,خيال,فانتازيا,سحر,ساحر
Dragons|dragon,dragons,تنين
Epic Fantasy|epic
Science Fiction|sci fi,scifi,science fiction,space,aliens,alien,robots,robot,future,futuristic,galaxy,خيال علمي,فضاء,روبوت,مستقبل
Dystopian|dystopian,dystopia,dystopias
Post-Apocalyptic|apocalypse,post apocalyptic,zombie,zombies
Horror,Spooky|horror,scary,creepy,spooky,ghost,ghosts,haunted,terrifying,رعب,مرعب,مخيف,اشباح
Thriller,Page-Turner,Suspense|thriller,thrillers,exciting,gripping,suspense,intense,page turner,addictive,تشويق,مشوق,مشوقه,اثاره,مثير,حماسي,حماس
Action,Fast-Paced|action,fast paced,اكشن
Mystery,Detective|mystery,detective,whodunit,clues,puzzle,investigation,غموض,لغز,الغاز,بوليسي,تحقيق
Crime|crime,murder,serial killer,police,جريمه,جرائم
Mind-Bending,Twisty|twist,twists,plot twist,twisty,mind bending,mind blowing,تويست,غير متوقع
Psychological|psychological,نفسي
Romance,Love Story|romance,romantic,love story,dating,relationship,relationships,حب,رومانسي,رومانسيه,غرام
Heartwarming,Feel-Good|heartwarming,cozy,comforting,wholesome,uplifting,feel good,lighter,light read,اخف,خفيفه,relaxing,easy read,خفيف,مريح,بسيط
Humor,Comedy|funny,humor,humour,comedy,hilarious,laugh,witty,satire,كوميدي,مضحك,اضحك,فكاهي,ضحك,ساخر,سخريه
Tearjerker,Emotional|sad,cry,tearjerker,emotional,heartbreaking,tragic,moving,حزين,حزينه,ابكي,مؤثر,تراجيدي
Drama|drama,دراما
Dark|dark,darker,gritty,اغمق,disturbing,مظلم,قاتم
Coming-of-Age|coming of age,growing up,high school
Teen,Young Adult|teen,teens,teenager,teenagers,young adult,مراهق,مراهقين
Kids,Children|kids,kid,child,children,toddler,baby,bedtime,picture book,اطفال,طفل,للاطفال,ابني,بنتي,ولادي
Classics|classic,classics,timeless,كلاسيك,كلاسيكي
History|history,historical,ancient,medieval,تاريخ,تاريخي,حضاره
War|war,wwii,ww2,world war,holocaust,soldier,military,حرب
Biography,Memoir|biography,biographies,life story,true story,memoir,autobiography,سيره,مذكرات,قصه حقيقيه
Self-Improvement,Motivational|self help,self improvement,motivation,motivational,habits,productivity,discipline,confidence,mindset,personal development,تطوير الذات,تنميه بشريه,تحفيز,عادات,ثقه,نجاح
Business,Entrepreneurship|business,entrepreneur,startup,startups,career,leadership,management,marketing,بيزنس,ريادة,اعمال,ادارة
Economics,Money|economics,money,finance,investing,اقتصاد,استثمار,فلوس,مال
Psychology|psychology,behavior,behaviour,mental,brain,علم نفس,عقل,سلوك
Philosophy,Thought-Provoking|philosophy,philosophical,meaning of life,existential,stoic,stoicism,deep,thought provoking,فلسفه,فلسفي,وجودي
Science,Popular Science|science,scientific,physics,biology,universe,evolution,cosmos,علوم,علم,فيزياء,كون
Educational|learn,learning,educational,knowledge,facts,informative,non fiction,nonfiction,اتعلم,تعلم,معلومات,ثقافه,ثقافي
Technology|technology,tech,programming,coding,software,developer,computer,برمجه,تكنولوجيا,حاسوب
Hacking,Cybersecurity|hacker,hacking,cybersecurity,security,اختراق
Adventure|adventure,journey,quest,explore,مغامره,مغامرات,رحله
Survival|survival,survive
Travel|travel,traveling,سفر
Poetry|poetry,poems,poem,شعر,اشعار,ديوان
Islamic,Religion|islamic,islam,religion,religious,faith,quran,prophet,دين,اسلامي,اسلاميات,ايمان
Spiritual|spiritual,spirituality,روحاني
Art|art,painting,design,creativity,فن,رسم
Politics|politics,political,government,revolution,سياسه,سياسي,ثوره
Short Read|short,quick read,brief,قصير,سريع
Egyptian|egyptian,egypt,مصري,مصريه,مصر
Mythology|mythology,myth,greek,norse,اساطير,اسطوره
Paranormal,Supernatural|vampire,vampires,paranormal,supernatural,werewolf,مصاص دماء
Time Travel|time travel
Spy,Espionage|spy,espionage,جاسوس,عميل
Legal Thriller,Courtroom|legal,lawyer,courtroom
Social Issues|social issues,society,racism,inequality,justice,مجتمع,اجتماعي
Family|family,mother,father,parenting,عائله,اسره
Friendship|friendship,friends,صداقه,اصدقاء
Food,Health|health,food,diet,nutrition,صحه,اكل
Sports|sports,football,soccer,racing,رياضه,كوره
Comics,Graphic Novel|comics,comic,graphic novel,manga,superhero,كوميكس,مانجا
Gaming|gaming,video games,gamer,العاب
`.trim().split('\n').map((line) => {
  const [tags, words] = line.split('|');
  return [tags.split(','), words.split(',').map(norm)];
});

// Movies, shows, games and anime -> the tags of books people who liked them tend to enjoy
const MEDIA = `
game of thrones,house of the dragon,the witcher,witcher,lord of the rings,rings of power,skyrim,elden ring,zelda,dragon age|Epic Fantasy,Fantasy,Adventure,Dark
harry potter,hogwarts,fantastic beasts,percy jackson,narnia,merlin,doctor strange,wizard of oz|Magic,Fantasy,Adventure,Friendship
stranger things,supernatural,vampire diaries,true blood,buffy,teen wolf|Paranormal,Supernatural,Teen,Mystery
black mirror,the matrix,interstellar,inception,blade runner,star wars,star trek,avatar,westworld,the expanse,doctor who,terminator,ex machina,tenet,arrival,gravity|Science Fiction,Futuristic,Space,Mind-Bending
hunger games,squid game,the walking dead,the last of us,mad max,fallout,v for vendetta,battle royale|Dystopian,Survival,Action,Dark
breaking bad,better call saul,narcos,peaky blinders,the sopranos,the godfather,ozark,money heist,la casa de papel,prison break,mindhunter,dexter,true detective,mr robot,gone girl|Crime,Thriller,Suspense,Dark
sherlock,poirot,knives out,murder on the orient express,enola holmes,criminal minds,csi,law and order|Mystery,Detective,Whodunit,Crime
the conjuring,insidious,annabelle,hereditary,midsommar,get out,scream,american horror story,the haunting|Horror,Spooky,Supernatural,Dark
titanic,the notebook,bridgerton,la la land,crazy rich asians,love island,k drama,kdrama,korean drama,crash landing on you,love actually,romcom|Romance,Love Story,Feel-Good,Emotional
friends,the office,brooklyn nine nine,parks and rec,big bang theory,how i met your mother,seinfeld,modern family,ted lasso,schitts creek|Humor,Comedy,Light Read,Friendship
avengers,marvel,spider man,spiderman,batman,superman,x men,deadpool,justice league,iron man,thor,guardians of the galaxy|Action,Adventure,Superhero,Comics
naruto,one piece,attack on titan,death note,dragon ball,demon slayer,my hero academia,anime,bleach,jujutsu kaisen,fullmetal alchemist,ghibli,spirited away|Adventure,Fantasy,Action,Young Adult
oppenheimer,chernobyl,band of brothers,saving private ryan,dunkirk,the pianist,the crown,vikings,gladiator,braveheart,downton abbey,the last kingdom,troy|History,Historical Fiction,War,Drama
the social network,billions,shark tank,succession,the wolf of wall street,the big short,moneyball,wall street,suits,the founder|Business,Biography,Economics,Entrepreneurship
planet earth,our planet,blue planet,brian cox,national geographic,documentary,mythbusters,kurzgesagt|Science,Educational,Nature,Popular Science
toy story,frozen,the lion king,moana,encanto,finding nemo,shrek,minions,peppa pig,paw patrol,bluey,cocomelon,disney,pixar,zootopia,inside out,ratatouille,kung fu panda,how to train your dragon|Kids,Family,Adventure,Humor
good will hunting,forrest gump,the shawshank redemption,the green mile,whiplash,the pursuit of happyness,dead poets society,a beautiful mind,life is beautiful,ted talk|Inspirational,Drama,Self-Improvement,Emotional
joker,american psycho,black swan,memento,taxi driver,shutter island,prisoners,nightcrawler,the prestige,the usual suspects|Psychological,Dark,Mind-Bending,Thriller
الاختيار,رجال الظل,ليالي الحلميه,رافت الهجان,المداح,الكبير اوي,ابن حلال,الجماعه,لن اعيش في جلباب ابي,قيامه ارطغرل,كورولوش,صلاح الدين|Arabic,Egyptian,Drama,History
`.trim().split('\n').map((line) => {
  const [names, tags] = line.split('|');
  return [names.split(',').map(norm), tags.split(',')];
});

// Arabic names for the main tags (used when the customer writes in Arabic)
const AR = {
  Fantasy: 'خيال', 'Science Fiction': 'خيال علمي', Horror: 'رعب', Thriller: 'تشويق', Mystery: 'غموض', Crime: 'جريمة',
  Romance: 'رومانسية', Humor: 'كوميديا', Drama: 'دراما', History: 'تاريخ', Biography: 'سيرة', Philosophy: 'فلسفة',
  Science: 'علوم', Business: 'أعمال', 'Self-Improvement': 'تطوير الذات', Kids: 'أطفال', Teen: 'مراهقين',
  Classics: 'كلاسيكيات', Adventure: 'مغامرة', Emotional: 'مؤثر', Dystopian: 'ديستوبيا', Psychology: 'علم نفس',
  Spooky: 'مخيف', Magic: 'سحر', Suspense: 'تشويق', 'Page-Turner': 'مشوق', 'Social Issues': 'قضايا اجتماعية',
  'Historical Fiction': 'رواية تاريخية', Epic: 'ملحمي', 'Epic Fantasy': 'خيال ملحمي', Supernatural: 'خارق للطبيعة', Survival: 'بقاء',
  Action: 'أكشن', Tearjerker: 'حزين', Memoir: 'مذكرات', 'Love Story': 'قصة حب', 'Light Read': 'قراءة خفيفة', 'Short Read': 'قراءة قصيرة',
  Dark: 'غامق', Political: 'سياسي', Religion: 'دين', Comedy: 'كوميديا', Family: 'عائلة', Friendship: 'صداقة', Technology: 'تكنولوجيا',
  Islamic: 'إسلامي', Poetry: 'شعر', Egyptian: 'مصري', Arabic: 'عربي', Educational: 'تعليمي', Heartwarming: 'مريح',
};

// Words that carry no meaning for searching
const STOP = new Set(
  ('the and for with about something like book books want read give recommend suggest looking similar good some any have you ' +
   'that this from what need please can could would your more another tell best new one also just really very love loved liked ' +
   'watched movie show series film anything which when where there their they them been were will does into than then only ' +
   'other else different cheap cheaper under less much for are not but who how why its has had was too get got see saw ' +
   'كتاب كتب عايز عاوز اريد ابغي ممكن لو سمحت حاجه انا اللي ده دي في من علي عن مع او').split(' ').map(norm)
);

module.exports = { TOPICS, MEDIA, AR, STOP };
