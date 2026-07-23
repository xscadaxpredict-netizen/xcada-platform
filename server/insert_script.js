const sqlite3 = require('sqlite3');
const db = new sqlite3.Database('_appdata/project.fuxap.db');

const newScript = {
  id: 'script_randomizer_1',
  name: 'Randomizer',
  parameters: [],
  mode: 'SERVER',
  scheduling: { mode: 'interval', interval: 1000 },
  code: "var state = Math.random() > 0.5 ? 'On' : 'Off';\n$setTag('RandomState', state);"
};

const value = JSON.stringify(newScript);
db.run('INSERT OR REPLACE INTO scripts (name, value) VALUES (?, ?)', ['script_randomizer_1', value], function(err) {
  if (err) console.error('Error:', err);
  else console.log('Script inserted successfully. Row ID:', this.lastID);
  db.close();
});
