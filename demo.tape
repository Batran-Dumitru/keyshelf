# Renders docs/demo.gif with https://github.com/charmbracelet/vhs: `vhs demo.tape`
# Needs a working .env, and demo/stripe must not exist yet (add refuses duplicates). Typed values go into the hidden prompt, so they never show.
Output docs/demo.gif
Set FontSize 18
Set Width 1000
Set Height 520
Set TypingSpeed 40ms

Type "keyshelf list" Enter Sleep 2.5s
Type "keyshelf add demo/stripe" Enter
Wait+Screen /Value for/
Type "not-a-real-key-1" Enter
Wait+Screen /Added/ Sleep 1.5s
Type "keyshelf rotate demo/stripe" Enter
Wait+Screen /New value for/
Type "not-a-real-key-2" Enter
Wait+Screen /Rotated/ Sleep 1.5s
Type "keyshelf list" Enter Sleep 3s
