# Video preferences

How the owner of these videos wants them made. Read this before writing a script. It holds taste, not mechanics, which are in [README.md](README.md). Add to it when a review brings a new preference, and replace a rule when a later review contradicts it.

## Voice and script

- One narrator, the Windows voice **Daniel**, for every line. Two alternating voices were tried and dropped. The game's own announcer and radio keep their effects.
- Brazilian Portuguese, informal and short. Speak to the viewer (`você`) and allow a joke.
- Say what the viewer is looking at, while it is on screen. If the line names a thing, the shot shows that thing. If something was replaced, show the old one first.
- Check every rule in the code before narrating it. "The holder plays with golden guns" sounded as if all of them were available, and only two are.
- Keep one running theme and return to it. The novidades video is a lunch invitation, and "Antes de comer, uma entrega" ties a mode to it.
- Do not present a new feature as if it had always existed. "The speakers now play music" implied the speakers were already there. Say that the maps gained speakers.
- Say each mode by the full name the game shows, such as Gincana da Calindra.
- Do not limit a fact to one map or mode when it holds for all of them.
- Check how the voice reads foreign words and plurals, and fix them in `SAY`. A speech recogniser finds most problems, a person has the last word.

## Pace

- Between modes, pause only a little longer than between other topics. About 3.8 seconds without voice, the same for every mode, with the next theme already playing. Five to seven seconds was too long.
- Longer musical pauses (about five seconds) belong at large changes of subject, such as from modes to weapons.
- In the pauses between modes, never repeat a scene. Each pause gets its own shot.
- No accidental silence. More than three seconds without voice, featured music or a planned pause is a mistake.
- Show more gameplay before the ending.
- A longer video is fine when it explains more. About 12 to 13 minutes is the upper end so far.
- Simple modes go faster than modes with many rules.

## Music and sound

- Music must be felt, not only present. Lower it under the voice, but never bury it.
- Music never gets louder than the narrator, not even with nobody talking. With the voice near −16 LUFS, keep it at or below about −26.5 under speech, −23 between sentences and −19.5 in the pauses between modes. A featured radio station may reach −17.5 while it plays alone. Effects over speech stay below −24.
- Each mode gets its own theme, which also works as the transition into it.
- Tense modes, weapons and the finale want a dark, cinematic mood: pulsing bass, war drums, low brass, room before a hit. Comic modes keep their light themes.
- Reference tracks are for mood only. Never copy a melody or a sample, never commit the files, and never change the game's own music for a video.
- Check the level above 200 Hz as well as the total. Laptop and phone speakers barely play what is below it.
- When the subject is a sound, such as a radio station, a kitchen or a toy train, let it play without score or voice over it.

## Picture

- One continuous take beats several cuts when the subject is a change of state: cameras, reloads, leaning out.
- Nothing may cover the subject. Hide titles, lists and the HUD when they are in the way.
- Name each option on screen when it is used, with its key, and ring the control being clicked.
- Show a scene once. When a scene has a sound, let it be heard on that first visit instead of coming back to the same place later for the sound.
- Show every variation of a set. Show them side by side at the same time, in a grid that loops two or three times so they can be read.
- Explain a mode step by step with a real match: goal, route, rules, time limits, special events. Keep each step to one or two short sentences. 67 seconds for Eu Entrego felt slow.
- The side topic list never gives away what comes next. It shows the topics of the current chapter told so far and lights the current one; a topic to come is not drawn, and its row slides in from the right when the topic starts (about 0.45 s, 0.4 s after the chapter card for a chapter's first topic). The closing recap of the modes shows all of them. Hide the list where a card already uses that side.
- Every change of subject gets a small banner with the chapter and the topic. It sits in the top left corner, where no gun or subject is.
- A finished chapter folds into a green pill at the top of the topic column.
- No static or empty scene. People move and the camera glides.
- Closing scenes are staged, near and clear, and bodies fall inside the picture. Show several modes, some in slow motion.
- Use moments with action. A character that stands still, spins or trembles is a bad take.
- Show an overview at least once when the subject is a place or a match.
- Highlight small details, such as an indicator light, with a zoom or an arrow.
- When the narration names an object or a weapon, show its 3D model on the card.
- When an original gun or screen changed, show before and after side by side.
- No first person shot may face the floor.
- Move the camera in one smooth, eased movement, not back and forth.
- A quality comparison uses several examples whose difference reads at a glance, side by side.
- Show all options of a rule at once, and light the one the narrator names.
- Weather fills the whole frame, not a box in the middle of it.
- A defect seen in the video, such as a flickering face or a bad gun, is fixed in the game and the scene is filmed again. The video shows the game as it is today. Never hide the defect with an edit or another angle.
- Do not stretch a clip so that its frames repeat. Film it at the length it is shown.

## Delivery

- Start with a cover made from the game's start screen. When the start screen itself changed, hold the old one for about two seconds and let it meet the new one in a slow fade, as a surprise, on a musical hit, with ANTES and DEPOIS labels.
- The opening music is energetic.
- 1080p, 30 fps, MP4. Give each delivery a new version number and never replace an earlier one.
- Copy the final file to the owner's downloads folder.
- Keep media, recordings and model caches out of git. Only text goes in.
- Before delivery, watch the frames of every changed scene in the final file, not in the draft.
