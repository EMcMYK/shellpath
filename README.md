# ShellPath

A Duolingo-style game for learning Linux and the terminal, made for complete beginners.
It runs entirely in the browser with a simulated Linux shell and file system, so nothing
a player types can affect a real computer.

## Play

Open `index.html` in a browser. No install or build step is needed.

The whole app looks like a terminal session. The course is drawn as `tree` output (challenges are
`.ctf` files), stats live in a tmux-style status bar, and answers get systemd-style
`[  OK  ]` / `[FAILED]` verdicts. On the home screen you can click a lesson or type commands:
`start` (or just Enter), `play 2.1`, `practice`, `status`, `help`, `reset`.
Keyboard: `1`-`4` pick quiz answers, Enter checks and continues, Esc quits a lesson.
Ranks go n00b → script_kiddie → h4x0r → 1337 → r00t as XP grows.

Progress (XP, streak, hearts, finished lessons) is saved in the browser's localStorage.

## What's inside

- **Path:** 6 units and 24 lessons that unlock in order. Each unit ends with a sandbox challenge.
- **Exercises:** short explanations, multiple-choice questions, "type the command" questions,
  and hands-on tasks in a live terminal. The game checks each task against the state of the
  simulated file system.
- **New questions on replay:** every lesson comes in 3 versions, with different questions,
  file names and commands to type. The first play uses the original. Replays go through the other
  versions in random order before any repeats, so you never get the same version twice in a row.
  Review questions also use a random version.
- **Review as you go:** every lesson mixes in `REVIEW` questions from earlier lessons: a warm-up
  at the start, and longer lessons get one or two more between topics. The pool holds every quiz
  and type-the-command question, plus a command-recall question for the key hands-on tasks.
  Questions you got wrong (or needed "show me the answer" for) come back more often until you get
  them right. Practice sessions draw from the same pool.
- **XP, streaks and hearts:** 10 XP per lesson (+5 with no mistakes), 20 XP per challenge.
  The daily goal is 30 XP. Wrong answers cost a heart and come back at the end of the lesson.
  Hearts refill every 30 minutes, and each Practice session gives one back.

| Unit | Commands |
| --- | --- |
| 1 First Steps | `whoami` `echo` `pwd` `ls` `clear` |
| 2 Getting Around | `cd` `..` `~` absolute/relative paths, `ls -a`, `ls -l` |
| 3 Reading Files | `cat` `head` `tail` `wc`, Tab completion |
| 4 Making Things | `mkdir` `touch` `>` `>>` `cp` `mv` `rm` `rmdir`, wildcards |
| 5 Search and Pipes | `grep` `|` `sort` `uniq` `find` `cut` |
| 6 Permissions and Power | `rwx`, `chmod`, running scripts, `sudo` |

## The simulated shell

`js/shell.js` supports pipes, `>`/`>>` redirection, `&&`, `||`, `;`, quotes, `$HOME`-style
variables, `~`, `*`/`?` wildcards, Tab completion, command history (↑/↓), file permissions,
`sudo`, and running executable scripts with `./script.sh`. Type `help` in any terminal to see
all commands.

## Files

```
index.html          page shell
style.css           all styles (light and dark themes)
js/shell.js         in-memory file system and bash-like shell
js/lessons.js       the curriculum: units, lessons, steps and checks
js/app.js           game logic and UI
tests/              curriculum test (runs every task's answer through the shell)
build.js            bundles everything into dist/shellpath.html
```

## Adding a lesson

Add an entry to a unit's `lessons` array in `js/lessons.js`. Write all text in American English
(color, behavior, practice, math, mom). A task step looks like this:

```js
{ type: 'task', goal: 'List hidden files.', check: ran('ls', hasFlag('a')), hint: 'Use ls with -a.', answer: 'ls -a' }
```

To add another version of a step, add an entry to `ALTS` near the end of `js/lessons.js`, keyed
by `lessonId#stepIndex`. Each entry lists overrides for versions 1 and 2 (`null` keeps the
original). Steps that depend on each other should change together in the same version.

Add `recall: { q, answers }` to a task to also turn it into a review question for later lessons.
Phrase it with fresh names (for example, `mkdir music` when the lesson used `mkdir games`) so the
player has to recall the command, not just the exact text.

Then run the test. It plays every version of every lesson, checks that every `answer` passes its own `check`, and that every
fill or recall answer starts with a command the shell knows:

```bash
node tests/curriculum.test.js
```
