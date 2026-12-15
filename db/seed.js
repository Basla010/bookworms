const db = require('./database');

// [title, author, category, description, price, stock, cover_color]
const books = [
  // Programming
  ["Refactoring", "Martin Fowler", "Programming", "Improving the design of existing code, step by step.", 47.99, 12, "#0f766e"],
  ["Code Complete", "Steve McConnell", "Programming", "A practical handbook of software construction.", 54.0, 9, "#1e40af"],
  ["Design Patterns", "Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides", "Programming", "Elements of reusable object-oriented software.", 52.5, 10, "#9f1239"],
  ["You Don't Know JS Yet", "Kyle Simpson", "Programming", "A deep dive into the core mechanics of JavaScript.", 24.99, 18, "#a16207"],
  ["JavaScript: The Good Parts", "Douglas Crockford", "Programming", "The elegant subset of JavaScript worth using.", 22.0, 15, "#ca8a04"],
  ["Effective C++", "Scott Meyers", "Programming", "55 specific ways to improve your programs and designs.", 44.0, 11, "#1d4ed8"],
  ["A Tour of C++", "Bjarne Stroustrup", "Programming", "A concise overview of modern C++.", 38.0, 14, "#2563eb"],
  ["Python Crash Course", "Eric Matthes", "Programming", "A hands-on, project-based introduction to Python.", 33.99, 22, "#0369a1"],
  ["Head First Java", "Kathy Sierra, Bert Bates", "Programming", "A brain-friendly guide to Java.", 41.0, 13, "#c2410c"],
  ["The Mythical Man-Month", "Frederick P. Brooks Jr.", "Programming", "Essays on software engineering and managing projects.", 31.0, 8, "#475569"],
  ["Learning SQL", "Alan Beaulieu", "Programming", "Master the fundamentals of SQL and database queries.", 36.0, 16, "#0e7490"],

  // Computer Science
  ["Structure and Interpretation of Computer Programs", "Harold Abelson, Gerald Jay Sussman", "Computer Science", "A classic introduction to programming and computation.", 58.0, 6, "#7c2d12"],
  ["Computer Networks", "Andrew S. Tanenbaum", "Computer Science", "Networking from the physical layer up to applications.", 85.0, 7, "#047857"],
  ["Modern Operating Systems", "Andrew S. Tanenbaum, Herbert Bos", "Computer Science", "Principles and design of operating systems.", 87.0, 6, "#92400e"],
  ["Artificial Intelligence: A Modern Approach", "Stuart Russell, Peter Norvig", "Computer Science", "The leading textbook on artificial intelligence.", 95.0, 8, "#6d28d9"],
  ["Database Internals", "Alex Petrov", "Computer Science", "A deep dive into how databases and distributed systems work.", 49.99, 9, "#be123c"],
  ["Designing Data-Intensive Applications", "Martin Kleppmann", "Computer Science", "The big ideas behind reliable, scalable, maintainable systems.", 56.0, 14, "#115e59"],
  ["Computer Organization and Design", "David A. Patterson, John L. Hennessy", "Computer Science", "The hardware/software interface.", 72.0, 7, "#4338ca"],
  ["The Art of Computer Programming, Volume 1", "Donald E. Knuth", "Computer Science", "Fundamental algorithms by the legendary computer scientist.", 79.0, 5, "#374151"],
  ["Algorithms", "Robert Sedgewick, Kevin Wayne", "Computer Science", "A widely used introduction to algorithms and data structures.", 68.0, 10, "#7c3aed"],
  ["Code", "Charles Petzold", "Computer Science", "The hidden language of computer hardware and software.", 29.99, 17, "#b91c1c"],

  // Cybersecurity
  ["The Web Application Hacker's Handbook", "Dafydd Stuttard, Marcus Pinto", "Cybersecurity", "Finding and exploiting security flaws in web applications.", 49.0, 8, "#1f2937"],
  ["Hacking: The Art of Exploitation", "Jon Erickson", "Cybersecurity", "How hackers think, with hands-on exploitation techniques.", 39.99, 10, "#166534"],
  ["Security Engineering", "Ross Anderson", "Cybersecurity", "A guide to building dependable distributed systems.", 64.0, 7, "#334155"],
  ["The Cuckoo's Egg", "Cliff Stoll", "Cybersecurity", "The true story of one man's hunt for a computer spy.", 17.99, 15, "#3f3f46"],
  ["Ghost in the Wires", "Kevin Mitnick", "Cybersecurity", "The memoir of one of the world's most famous hackers.", 18.99, 12, "#0f172a"],
  ["Cryptography Engineering", "Niels Ferguson, Bruce Schneier, Tadayoshi Kohno", "Cybersecurity", "Design principles and practical applications of cryptography.", 45.0, 8, "#1e293b"],

  // Science Fiction
  ["Neuromancer", "William Gibson", "Science Fiction", "The novel that defined cyberpunk.", 13.99, 20, "#0e7490"],
  ["Foundation", "Isaac Asimov", "Science Fiction", "A mathematician predicts the fall of a galactic empire.", 12.99, 25, "#1d4ed8"],
  ["1984", "George Orwell", "Science Fiction", "A chilling vision of a totalitarian future.", 11.99, 35, "#991b1b"],
  ["The Martian", "Andy Weir", "Science Fiction", "An astronaut stranded on Mars fights to survive.", 15.99, 28, "#c2410c"],
  ["Ender's Game", "Orson Scott Card", "Science Fiction", "A gifted child is trained to save humanity.", 13.5, 22, "#115e59"],
  ["Brave New World", "Aldous Huxley", "Science Fiction", "A society engineered for stability, and its cost.", 12.5, 24, "#7e22ce"],
  ["The Hitchhiker's Guide to the Galaxy", "Douglas Adams", "Science Fiction", "A comic journey through space after Earth is demolished.", 11.99, 30, "#0369a1"],

  // Fantasy
  ["The Hobbit", "J.R.R. Tolkien", "Fantasy", "Bilbo Baggins joins a quest to reclaim a dwarf kingdom.", 14.99, 30, "#15803d"],
  ["The Fellowship of the Ring", "J.R.R. Tolkien", "Fantasy", "The first part of The Lord of the Rings.", 16.99, 26, "#854d0e"],
  ["A Game of Thrones", "George R. R. Martin", "Fantasy", "Noble families fight for the Iron Throne of Westeros.", 17.99, 20, "#475569"],
  ["The Name of the Wind", "Patrick Rothfuss", "Fantasy", "The story of a legendary wizard, told in his own words.", 16.5, 18, "#7c2d12"],
  ["Harry Potter and the Philosopher's Stone", "J.K. Rowling", "Fantasy", "A boy discovers he is a wizard and starts at Hogwarts.", 15.99, 40, "#b45309"],

  // Fiction
  ["To Kill a Mockingbird", "Harper Lee", "Fiction", "A young girl watches her father defend a man in a racially charged trial.", 14.99, 25, "#92400e"],
  ["The Great Gatsby", "F. Scott Fitzgerald", "Fiction", "A portrait of wealth, love, and illusion in 1920s America.", 10.99, 30, "#0f766e"],
  ["The Alchemist", "Paulo Coelho", "Fiction", "A shepherd travels in search of his personal legend.", 13.99, 33, "#ca8a04"],
  ["Crime and Punishment", "Fyodor Dostoevsky", "Fiction", "A student's crime and the torment that follows.", 14.5, 15, "#3f3f46"],
  ["Pride and Prejudice", "Jane Austen", "Fiction", "Elizabeth Bennet and Mr. Darcy in a classic comedy of manners.", 9.99, 28, "#be185d"],
  ["The Little Prince", "Antoine de Saint-Exupéry", "Fiction", "A pilot meets a young prince who has traveled from another planet.", 10.5, 32, "#0284c7"],

  // Self-Help
  ["Deep Work", "Cal Newport", "Self-Help", "Rules for focused success in a distracted world.", 17.5, 21, "#1e3a8a"],
  ["The 7 Habits of Highly Effective People", "Stephen R. Covey", "Self-Help", "Powerful lessons in personal change.", 16.99, 27, "#166534"],
  ["Thinking, Fast and Slow", "Daniel Kahneman", "Self-Help", "How two systems of thought shape our judgments and decisions.", 18.99, 20, "#4c1d95"],

  // Business
  ["The Lean Startup", "Eric Ries", "Business", "How continuous innovation creates successful businesses.", 19.99, 16, "#0369a1"],
  ["Zero to One", "Peter Thiel, Blake Masters", "Business", "Notes on startups, or how to build the future.", 17.0, 19, "#1f2937"],
  ["Rich Dad Poor Dad", "Robert T. Kiyosaki", "Business", "What the rich teach their kids about money.", 14.99, 26, "#15803d"],

  // Science
  ["A Brief History of Time", "Stephen Hawking", "Science", "From the Big Bang to black holes, for the general reader.", 16.99, 18, "#1e3a8a"],
  ["Cosmos", "Carl Sagan", "Science", "A personal voyage through the universe.", 18.0, 14, "#312e81"],
  ["The Selfish Gene", "Richard Dawkins", "Science", "A gene's-eye view of evolution.", 15.99, 12, "#166534"],

  // History
  ["Sapiens", "Yuval Noah Harari", "History", "A brief history of humankind.", 19.99, 30, "#9a3412"],
  ["Guns, Germs, and Steel", "Jared Diamond", "History", "The fates of human societies.", 17.5, 13, "#78350f"],

  // Philosophy
  ["Meditations", "Marcus Aurelius", "Philosophy", "The private reflections of a Roman emperor.", 9.99, 25, "#44403c"],
  ["The Art of War", "Sun Tzu", "Philosophy", "The ancient treatise on strategy and conflict.", 8.99, 28, "#7f1d1d"],
];

const exists = db.prepare('SELECT id FROM books WHERE title = ? AND author = ?');
const insert = db.prepare(
  'INSERT INTO books (title, author, category, description, price, stock, cover_color) VALUES (?, ?, ?, ?, ?, ?, ?)'
);

let added = 0;

db.transaction(() => {
  for (const book of books) {
    if (exists.get(book[0], book[1])) continue; // already in the database
    insert.run(...book);
    added++;
  }
})();

console.log(`Added ${added} new books (${books.length - added} already existed)`);