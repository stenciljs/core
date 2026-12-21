export interface Greeting {
  name: string;
  punctuation?: string;
}

export const formatGreeting = ({ name, punctuation = '!' }: Greeting) =>
  `Hello, ${name}${punctuation}`;
