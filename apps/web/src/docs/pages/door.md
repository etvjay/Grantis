---
title: Run the door
summary: Scan the code on someone's phone and know whether to let them in.
time: ~2 min
---
## Scan someone in

1. Open [Door](/app/studio/door) on a phone or a laptop with a camera, and allow the camera.
2. Hold their code in the frame.
3. Read the answer, and choose **Let them in**.

Turn on **Let people in straight away** to skip step 3 when there's a queue.

## What it can say

| Answer | What it means |
|---|---|
| Let them in | The pass is good, and the code came from their phone just now |
| They just came in | The pass was used in the last 15 minutes. Look twice, then decide |
| Already used, or no visits left | Every visit has been used |
| This pass has ended | It ran out, and it says when |
| Too early | The class isn't today |
| Not approved yet | They've paid, but nobody has said yes |
| Not for this studio | It's a real pass for somewhere else |
| An old code | More than two minutes old. Usually a screenshot |
| Not from their phone | The code was made by another device |
| Can't check right now | Stellar didn't answer, so we won't guess |

## Why a screenshot doesn't work

The code isn't a picture of the pass. It's a fresh signature, made by a key that lives on the holder's phone. It says which order it's for and what time it is, and it changes every 20 seconds.

The contract checks the signature itself when you let someone in. It refuses a code that's over two minutes old, one that has been used, or one from any other device. So every entry on Stellar is proof that the holder's own phone was there.

## Who can do it

You can, and so can anyone on [your team](/docs/team#add-someone) who's allowed to let people in. Each entry is a transaction, so an extension wallet asks for a signature every time. For a busy door, give the job to someone who signs in with email or a test wallet, which sign by themselves.

## If their phone is dead

There's no way around the code, on purpose. They can sign in on another phone and move their codes there, which takes one signature. Otherwise look them up under **People** and use your judgment. That visit won't be recorded.
