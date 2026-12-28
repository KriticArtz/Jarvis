set -e
cd /tmp/U
for s in grade game split; do
  off=$(python3 -c "print({'grade':0,'game':8,'split':17}['$s'])")
  ev=$(python3 -c "import json;print(json.dumps(json.load(open('ev.json'))['$s']))")
  python3 mix.py $s.json $off $s.wav "$ev"
  PAGE=$s.html NODE_PATH=$(npm root -g) node cap.js $s.json $s-v.mp4
  ffmpeg -y -loglevel error -i $s-v.mp4 -i $s.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest $s-final.mp4
  echo done $s
done
echo ALLDONE
