import lionImg from '../assets/images/sample_safari_lion_1796290484032.jpg';
import rocketImg from '../assets/images/sample_space_rocket_1796290484817.jpg';
import butterflyImg from '../assets/images/sample_garden_butterfly_1796290485215.jpg';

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
    src: lionImg,
    recommendedColors: 8,
  },
  {
    id: 'rocket',
    title: 'חללית בחלל',
    src: rocketImg,
    recommendedColors: 7,
  },
  {
    id: 'butterfly',
    title: 'פרפר על פרח',
    src: butterflyImg,
    recommendedColors: 9,
  },
];
