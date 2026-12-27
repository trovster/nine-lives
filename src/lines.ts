/** Every remark, by what has just happened. */
export const LINES = {
  first: ['Mind the pie.', 'Loser buys the crisps.', 'No running up.', 'That’s somebody’s pint. Aim left.'],
  flopper: ['Straight down the middle, like you meant it.', 'All nine. Sit down before you spoil it.', 'Somebody fetch a bucket of water.', 'They’ve got eight lives left.'],
  spare: ['All nine, in two goes. Like a wardrobe.', 'Tidy.', 'That’s the lot.'],
  clear: ['Eventually.', 'Got there. Took the scenic route.', 'Last one out, turn off the lights.'],
  duck: ['That’s a duck.', 'Not one. Not even by accident.', 'They’re laughing. Look at them.'],
  cush: ['Off the side. It doesn’t count, and it was beautiful.', 'That’s a cush. Nobody saw. Everybody saw.', 'The side was asking for it.'],
  miss: ['The one at the back is laughing.', 'You’ve cleaned that bit nicely.', 'It’s warming up.', 'They heard you coming.'],
  one: ['One’s a start.', 'That one had it coming.', 'You’ve upset him.'],
  eight: ['Eight. He’ll be telling people about this.', 'One left. He looks smug.'],
  good: ['They felt that upstairs.', 'Mind the glasses.', 'Have some of that.', 'Lovely noise.'],
  theirGood: ['Clap politely.', 'They’ve done this before.', 'Say “lucky”. Quietly.'],
  theirBad: ['Say “unlucky”. Don’t smile.', 'Unlucky. Hah.', 'Offer them the bumpers.'],
  theirCush: ['Off the side. Tell them it counts. It doesn’t.', 'They’ll blame the floor.'],
  hot: ['Twice running. The ball’s on fire.', 'It’s never been this warm in here.'],
  last: ['Last ball. No pressure.', 'Last ball. Everyone’s stopped talking.'],
  won: ['Do try to be modest.', 'Put that on the slate.', 'Somebody hide the darts. They’re on a roll.'],
  lost: ['The floor slopes. Say that.', 'It was the wrong ball.', 'You were being polite.'],
  friends: ['Shake hands. Nicely.', 'Everybody else is buying.'],
  draw: ['Nobody’s any good.', 'Two halves of the same pint.'],
  best: ['Your best yet. Nobody was watching.', 'A new best. Tell the dog.'],
  alone: ['You’ve done better.', 'The pins won’t tell anyone.', 'One more. Just to be sure.'],
} as const
export type When = keyof typeof LINES

const last = new Map<When, string>()
/** Something to say, and never the same thing twice running. */
export function remark(when: When, random: () => number = Math.random): string {
  const all: readonly string[] = LINES[when], others = all.length > 1 ? all.filter(l => l !== last.get(when)) : all, line = others[Math.floor(random() * others.length)]!
  last.set(when, line)
  return line
}
/** The button that starts another, which has heard it before. */
export const again = (games: number) => games >= 3 ? 'You said that an hour ago.' : 'One more game'
