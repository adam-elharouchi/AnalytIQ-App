/** Signing out leaves none of the student's pages on the phone. */
import { clearPageFiles } from '@/lib/pageFiles';
import { draft } from '@/scan/draft';

let mockFolders: Set<string>;
let mockStubborn: string | null;
const mockCleared: string[] = [];
let mockTmp: string[];
jest.mock('expo-file-system', () => {
  class Directory {
    name: string;
    constructor(_parent: string, name: string) {
      this.name = name;
    }
    list() {
      return mockTmp.map((n) => new Directory('tmp', n));
    }
    get exists() {
      return mockFolders.has(this.name);
    }
    delete() {
      // The real one throws when there is nothing to delete.
      if (this.name === mockStubborn || !this.exists) throw new Error('cannot delete');
      mockFolders.delete(this.name);
    }
  }
  return { Directory, Paths: { cache: 'cache', document: { parentDirectory: 'home' } } };
});
jest.mock('expo-image', () => ({
  Image: {
    clearDiskCache: async () => mockCleared.push('disk'),
    clearMemoryCache: async () => mockCleared.push('memory'),
  },
}));

beforeEach(() => {
  mockFolders = new Set(['Camera', 'DocumentPicker', 'ImageManipulator', 'ImagePicker', 'com.myanalytiq.app']);
  mockStubborn = null;
  mockTmp = [];
  mockCleared.length = 0;
  draft.add(['file:///one.jpg']);
});

it('deletes the copies of photos and PDFs, the pictures shown, and a scan not yet sent', async () => {
  await clearPageFiles();
  expect([...mockFolders]).toEqual(['com.myanalytiq.app']);
  expect(mockCleared.sort()).toEqual(['disk', 'memory']);
  expect(draft.get()).toEqual([]);
});

it("deletes iOS's own copy of a picked file, and nothing else it keeps there", async () => {
  mockTmp = ['com.myanalytiq.app-Inbox', 'TemporaryItems'];
  mockFolders = new Set(['tmp', ...mockTmp]);
  await clearPageFiles();
  expect([...mockFolders]).toEqual(['tmp', 'TemporaryItems']);
});

it('goes on when one folder will not go', async () => {
  mockStubborn = 'Camera';
  await clearPageFiles();
  expect([...mockFolders]).toEqual(['Camera', 'com.myanalytiq.app']);
  expect(mockCleared).toHaveLength(2);
});
