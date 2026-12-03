export interface SampleImageItem {
  id: string;
  title: string;
  src: string;
  recommendedColors: number;
}

export const SAMPLE_IMAGES: SampleImageItem[] = [
  {
    id: 'lion',
    title: 'גור אריות בסוואנה',
    src: './src/assets/images/sample_safari_lion_1796290484032.jpg',
    recommendedColors: 8,
  },
  {
    id: 'rocket',
    title: 'חללית בחלל',
    src: './src/assets/images/sample_space_rocket_1796290484817.jpg',
    recommendedColors: 7,
  },
  {
    id: 'butterfly',
    title: 'פרפר על פרח',
    src: './src/assets/images/sample_garden_butterfly_1796290485215.jpg',
    recommendedColors: 9,
  },
];
