import fs from 'node:fs/promises';
const response = await fetch('https://feeds.behold.so/lDsD9dAM5KzUaGYcNNlj');
if (!response.ok) throw new Error(`Feed returned ${response.status}`);
const feed = await response.json();
const ids = ['18242656738320353','17869268313675225','18101293601125856','18312342997245599','17879661132303213'];
await fs.mkdir('assets/img/social', {recursive:true});
for (const id of ids) {
  const post = feed.posts.find(post => post.id === id);
  if (!post?.sizes?.medium?.mediaUrl) throw new Error(`Missing preview: ${id}`);
  const image = await fetch(post.sizes.medium.mediaUrl);
  if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) throw new Error(`Invalid image: ${id}`);
  await fs.writeFile(`assets/img/social/instagram-${id}.jpg`, Buffer.from(await image.arrayBuffer()));
  console.log(`Saved preview ${id}`);
}
