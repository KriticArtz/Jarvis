set -e
cd /tmp/D
i=5
for s in jay priya leo; do
  off=$(python3 -c "print({'jay':0,'priya':9,'leo':18}['$s'])")
  python3 stories.py $s real
  python3 mix.py $s.json $off $s.wav
  PAGE=tmpl.html NODE_PATH=$(npm root -g) node cap.js $s.json $s-v.mp4
  ffmpeg -y -loglevel error -i $s-v.mp4 -i $s.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest $s-final.mp4
  echo done $s
done
echo ALLDONE
