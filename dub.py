"""Optional operator tool for a consented family video. Never clones voices."""
import argparse, os, time
from dotenv import load_dotenv
from sarvamai import SarvamAI
load_dotenv()
p=argparse.ArgumentParser()
p.add_argument("video")
p.add_argument("preset",help="Authorized preset voice ID from Sarvam")
p.add_argument("--source",default="te-IN")
p.add_argument("--target",default="en-IN")
p.add_argument("--consent",action="store_true",required=True)
args=p.parse_args()
client=SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"]).dubbing
job=client.create(source_language_code=args.source,target_language_codes=[args.target],voice_cloning=False,voice_id=args.preset,export_options=["video","srt"]).data
print("Job",job.job_id)
client.upload(job.upload_url,args.video,content_type="video/mp4").raise_for_status()
client.start(job.job_id)
for _ in range(90):
    time.sleep(10)
    exports=client.get_export_status(job.job_id).data.exports
    if exports and all(e.status in ("completed","failed") for e in exports):
        for item in exports:
            print(item.export_type,item.status,item.download_url or "")
        break
else:
    print("Check job status later with the job ID above.")
