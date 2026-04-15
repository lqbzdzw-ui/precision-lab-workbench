export interface Tag {
  id: string;
  categoryId: string;
  name: string;
  remark: string;
  image: string | null;
  promptPart: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  tags: Tag[];
}

export interface WorkspaceState {
  categories: Category[];
  selectedTagIds: string[];
  lastClickedTagId: string | null;
  promptText: string;
  history: any[];
}