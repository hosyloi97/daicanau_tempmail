"""Generate six original, royalty-free instrumental loops using synthesis.
Requires Python 3, numpy, and ffmpeg. No external samples or tunes.
"""
import math, pathlib, tempfile, wave, subprocess
import numpy as np
rate=32000
out=pathlib.Path(__file__).resolve().parents[1]/"public"/"audio"
out.mkdir(exist_ok=True)
# 8-bar original melodies. Values are MIDI notes and durations in beats.
songs={
 "tet":dict(bpm=108,instrument="pluck",scale=[60,62,64,67,69,72,74,76],chords=[(48,55,64),(50,57,67),(45,52,60),(55,62,69),(48,55,64),(53,60,69),(55,62,67),(48,55,64)],mel=[[(4,1),(3,.5),(2,.5),(3,1),(4,1)],[(5,1.5),(4,.5),(3,1),(1,1)],[(2,.5),(3,.5),(4,1),(2,1),(0,1)],[(1,1),(3,1),(4,1),(5,1)],[(6,.5),(5,.5),(4,1),(3,1),(2,1)],[(4,1),(5,.5),(4,.5),(3,2)],[(2,.5),(1,.5),(2,1),(3,1),(4,1)],[(5,1),(4,.5),(2,.5),(3,1),(0,1)]]),
 "christmas":dict(bpm=94,instrument="bell",scale=[60,62,64,65,67,69,71,72],chords=[(48,55,64),(45,52,60),(53,60,69),(55,62,71),(52,59,67),(53,60,69),(55,62,65),(48,55,64)],mel=[[(2,1),(4,.5),(5,.5),(4,1),(2,1)],[(0,.5),(2,.5),(5,1),(4,1),(2,1)],[(3,1),(5,1),(7,.5),(5,.5),(3,1)],[(4,1),(6,.5),(5,.5),(4,2)],[(2,.5),(4,.5),(6,1),(4,1),(1,1)],[(3,1),(7,1),(5,1),(3,1)],[(4,.5),(6,.5),(5,1),(3,1),(1,1)],[(2,1),(4,.5),(2,.5),(0,2)]]),
 "midautumn":dict(bpm=82,instrument="flute",scale=[62,64,66,69,71,74,76,78],chords=[(50,57,66),(47,54,62),(45,52,64),(50,57,66),(43,50,62),(45,52,69),(47,54,66),(50,57,66)],mel=[[(0,1),(3,2),(4,1)],[(3,1),(2,1),(1,2)],[(1,.5),(2,.5),(3,1),(4,2)],[(5,1),(4,1),(3,2)],[(3,1),(4,.5),(5,.5),(6,2)],[(5,1),(3,1),(2,2)],[(4,1),(3,1),(2,1),(1,1)],[(2,1),(1,1),(0,2)]]),
 "classic":dict(bpm=88,instrument="piano",scale=[60,62,64,65,67,69,71,72],chords=[(48,55,64),(52,59,67),(45,52,60),(53,60,69),(50,57,65),(55,62,71),(53,60,64),(48,55,64)],mel=[[(2,1),(3,1),(4,2)],[(6,1),(4,1),(2,2)],[(5,1),(4,.5),(2,.5),(0,2)],[(3,1),(5,1),(7,2)],[(6,1),(5,1),(3,2)],[(4,1),(2,1),(1,2)],[(3,1),(2,1),(4,2)],[(1,1),(2,1),(0,2)]]),
 "dark":dict(bpm=72,instrument="soft",scale=[57,59,60,62,64,65,67,69],chords=[(45,52,60),(41,48,57),(48,55,64),(43,50,59),(45,52,60),(50,57,65),(40,47,59),(45,52,60)],mel=[[(4,2),(2,2)],[(5,1),(4,1),(2,2)],[(3,1),(4,1),(6,2)],[(5,2),(3,2)],[(4,1),(2,1),(1,2)],[(2,1),(5,1),(7,2)],[(6,1),(4,1),(1,2)],[(2,1),(1,1),(0,2)]]),
 "blue":dict(bpm=112,instrument="pluck",scale=[60,62,64,65,67,69,71,72],chords=[(48,55,64),(55,62,71),(45,52,60),(53,60,69),(48,55,64),(50,57,65),(55,62,69),(48,55,64)],mel=[[(0,.5),(2,.5),(4,1),(2,1),(4,1)],[(6,.5),(4,.5),(1,1),(4,2)],[(5,1),(2,.5),(4,.5),(7,1),(5,1)],[(3,1),(5,1),(4,1),(3,1)],[(2,.5),(4,.5),(5,1),(7,1),(4,1)],[(3,1),(5,1),(6,1),(5,1)],[(4,.5),(6,.5),(5,1),(4,1),(1,1)],[(2,1),(4,1),(2,1),(0,1)]])
}
def synth(midi,duration,kind):
 n=max(1,int(duration*rate)); t=np.arange(n)/rate
 f=440*2**((midi-69)/12); phase=2*np.pi*f*t
 if kind=="bell":
  sig=np.sin(phase)+.28*np.sin(phase*2.01)*np.exp(-5*t)+.15*np.sin(phase*3.99)*np.exp(-7*t);env=np.exp(-3.2*t)
 elif kind=="flute":
  sig=np.sin(phase+.11*np.sin(2*np.pi*4.2*t))+.15*np.sin(2*phase)+.04*np.sin(3*phase);env=np.minimum(t/.045,1)*np.exp(-.68*t)
 elif kind=="soft":
  sig=np.sin(phase)+.25*np.sin(phase*1.003)+.12*np.sin(2*phase);env=np.minimum(t/.1,1)*np.exp(-1.1*t)
 elif kind=="piano":
  sig=np.sin(phase)+.3*np.sin(2*phase)*np.exp(-3*t)+.12*np.sin(3*phase)*np.exp(-5*t);env=np.exp(-1.6*t)
 else:
  sig=np.sin(phase)+.35*np.sin(2*phase)*np.exp(-3*t)+.18*np.sin(3*phase)*np.exp(-6*t);env=np.exp(-3*t)
 env*=np.minimum(t/.008,1)*np.minimum((duration-t)/.08,1).clip(0,1)
 return sig*env
def generate(name,spec):
 beat=60/spec["bpm"]; length=int(32*beat*rate); mix=np.zeros((length,2),dtype=float)
 def add(note,start,duration,kind,amp,pan):
  sig=synth(note,duration,kind)*amp; offset=int(start*rate); n=min(len(sig),length-offset)
  if n>0:
   mix[offset:offset+n,0]+=sig[:n]*math.sqrt((1-pan)/2); mix[offset:offset+n,1]+=sig[:n]*math.sqrt((1+pan)/2)
 for bar,chord in enumerate(spec["chords"]):
  start=bar*4*beat
  for j,note in enumerate(chord):
   add(note,start+j*.04,3.96*beat,"soft",.095,-.18+j*.18)
  for j in range(4):
   add(chord[j%3]+12,start+j*beat,beat*.77,"piano",.10,(-1)**j*.30)
  cur=start
  for step,dur in spec["mel"][bar]:
   add(spec["scale"][step]+12,cur,dur*beat*.94,spec["instrument"],.27,.08);cur+=dur*beat
 # Short stereo echo, then normalize and taper loop seam.
 delay=int(.18*rate); mix[delay:]+=mix[:-delay,::-1]*.13
 peak=np.max(np.abs(mix)); mix=mix/(peak or 1)*.72
 fade=int(rate*.05); mix[:fade]*=np.linspace(0,1,fade)[:,None];mix[-fade:]*=np.linspace(1,0,fade)[:,None]
 with tempfile.TemporaryDirectory(dir=out) as td:
  wav=pathlib.Path(td)/"source.wav"
  with wave.open(str(wav),"wb") as w:
   w.setnchannels(2);w.setsampwidth(2);w.setframerate(rate);w.writeframes((mix*32767).astype("<i2").tobytes())
  subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(wav),"-codec:a","libmp3lame","-b:a","80k",str(out/(name+".mp3"))],check=True)
 print(name,round(length/rate,2),"seconds")
for name,spec in songs.items():generate(name,spec)
