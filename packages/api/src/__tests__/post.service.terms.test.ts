import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db/index.js';
import { posts, postCategories, postTags, categories, tags } from '../db/schema.js';
import { createPost, getPostWithTerms, listPosts, updatePost } from '../services/post.service.js';
import { createTag } from '../services/tag.service.js';
import { createCategory } from '../services/category.service.js';

beforeEach(async () => {
  // FK-safe order: junction tables before parents.
  await db.delete(postCategories);
  await db.delete(postTags);
  await db.delete(posts);
  await db.delete(categories);
  await db.delete(tags);
});

describe('post service — getPostWithTerms joins tags and categories', () => {
  it('returns post + tags + categories for a post with 2 tags and 1 category', async () => {
    const tag1 = await createTag({ name: 'TypeScript' });
    const tag2 = await createTag({ name: 'Drizzle' });
    const cat = await createCategory({ name: 'Tech', slug: 'tech' });

    const post = await createPost({
      title: 'Hello',
      content: 'world',
      tagIds: [tag1.id, tag2.id],
      categoryIds: [cat.id],
    });

    const result = await getPostWithTerms(post.id);
    expect(result).not.toBeNull();
    // Original post fields preserved.
    expect(result?.id).toBe(post.id);
    expect(result?.title).toBe('Hello');
    expect(result?.content).toBe('world');
    // tags: 2 entries, each with id/slug/name.
    expect(result?.tags).toHaveLength(2);
    const tagNames = result?.tags.map(t => t.name).sort();
    expect(tagNames).toEqual(['Drizzle', 'TypeScript']);
    expect(result?.tags[0]).toHaveProperty('id');
    expect(result?.tags[0]).toHaveProperty('slug');
    expect(result?.tags[0]).toHaveProperty('name');
    // categories: 1 entry, each with id/slug/name.
    expect(result?.categories).toHaveLength(1);
    expect(result?.categories[0].id).toBe(cat.id);
    expect(result?.categories[0].slug).toBe('tech');
    expect(result?.categories[0].name).toBe('Tech');
  });

  it('returns empty arrays for a post with no tags or categories', async () => {
    const post = await createPost({ title: 'Lonely', content: 'no terms' });
    const result = await getPostWithTerms(post.id);
    expect(result).not.toBeNull();
    expect(result?.tags).toEqual([]);
    expect(result?.categories).toEqual([]);
  });

  it('returns null for a non-existent id', async () => {
    const result = await getPostWithTerms('does-not-exist');
    expect(result).toBeNull();
  });

  it('also resolves by slug (idOrSlug contract)', async () => {
    const cat = await createCategory({ name: 'Misc', slug: 'misc' });
    const post = await createPost({
      title: 'FindBySlug',
      content: 'body',
      categoryIds: [cat.id],
    });

    const byId = await getPostWithTerms(post.id);
    const bySlug = await getPostWithTerms(post.slug);
    expect(bySlug).not.toBeNull();
    expect(bySlug?.id).toBe(post.id);
    expect(bySlug?.categories).toHaveLength(1);
    expect(byId?.id).toBe(bySlug?.id);
  });
});
describe('post filters and term writes', () => {
  it('intersects both filters and never broadens a missing slug to all posts', async () => {
    const tag = await createTag({ name: 'Alpha' });
    const other = await createTag({ name: 'Other' });
    const category = await createCategory({ name: 'News', slug: 'news' });
    const common = { content: 'body', status: 'published' };
    const post = await createPost({ ...common, title: 'Both', categoryIds: [category.id], tagIds: [tag.id] });
    await createPost({ ...common, title: 'Tag only', tagIds: [other.id] });
    expect((await listPosts()).total).toBe(2);
    for (const filters of [
      { tag: 'typo' }, { category: 'typo' }, { category: 'news', tag: 'typo' },
      { tag: tag.slug, category: 'typo' }, { category: 'news', tag: other.slug },
    ]) {
      expect(await listPosts({ ...filters, status: 'published', limit: 1, fields: 'summary' }))
        .toEqual({ data: [], total: 0, page: 1, limit: 1 });
    }
    expect((await listPosts({ category: 'news', tag: tag.slug })).data).toEqual([post]);
  });

  it('rolls back all writes on a rejected create or edit, including both sets of terms', async () => {
    const a = await createTag({ name: 'A' });
    const b = await createTag({ name: 'B' });
    const category = await createCategory({ name: 'News', slug: 'news' });
    const input = { title: 'Before', content: 'text', categoryIds: [category.id] };
    await expect(createPost({ ...input, tagIds: ['missing'] })).rejects.toThrow(/FOREIGN KEY/);
    expect((await listPosts()).total).toBe(0);
    const post = await createPost({ ...input, tagIds: [a.id] });
    const before = await getPostWithTerms(post.id);
    await expect(updatePost(post.id, {
      title: 'After', slug: 'new', status: 'published', categoryIds: [], tagIds: [b.id, b.id],
    })).rejects.toThrow(/UNIQUE/);
    expect(await getPostWithTerms(post.id)).toEqual(before);
    await expect(updatePost(post.id, { categoryIds: ['unknown'] })).rejects.toThrow(/FOREIGN KEY/);
    expect(await getPostWithTerms(post.id)).toEqual(before);
    expect(await updatePost('missing', { tagIds: [a.id] })).toBeNull();
    await updatePost(post.id, { title: 'After', categoryIds: [], tagIds: [b.id] });
    expect(await getPostWithTerms(post.id)).toMatchObject({ title: 'After', categories: [], tags: [{ id: b.id }] });
  });
});
