// Sentences for comparing the language models: [sentence, accepted answers...], as in
// math-language.cases.mjs. Written before either model was asked, and not taken from
// ml/train/generate_dataset.py, so neither model has an advantage. Do not train on them.
export const UNSEEN = [
  // circles and other conics, described indirectly
  ['the unit circle moved so that it touches both axes in the first quadrant', '(x-1)^2+(y-1)^2=1'],
  ['circle tangent to the x axis with center (3, 2)', '(x-3)^2+(y-2)^2=4'],
  ['circle with area 9 pi', 'x^2+y^2=9'],
  ['circle whose circumference is 8 pi', 'x^2+y^2=16'],
  ['circle that has a diameter from (-3, 0) to (3, 0)', 'x^2+y^2=9'],
  ['top half of a circle with radius 4', 'y=sqrt(16-x^2)'],
  ['bottom half of the unit circle', 'y=-sqrt(1-x^2)'],
  ['two circles of radius 1 and 3 around the origin', ['x^2+y^2=1', 'x^2+y^2=9']],
  ['ellipse that is 4 wide and twice as tall as it is wide', 'x^2/4+y^2/16=1'],
  ['hyperbola where x times y is always 6', 'x*y=6', 'y=6/x'],
  // lines and sets of points
  ['line with x intercept 4 and y intercept 2', 'y=-x/2+2'],
  ['equation of the line that converts celsius to fahrenheit', 'y=1.8x+32'],
  ['all points where x and y add up to 5 on a graph', 'y=5-x'],
  ['the curve of points at distance 2 from (1, 1)', '(x-1)^2+(y-1)^2=4'],
  ['curve of points equally far from (0, 1) and the line y = -1', 'y=x^2/4'],
  ['diamond curve where the absolute values of x and y add up to 3', 'abs(x)+abs(y)=3'],
  // calculus
  ['tangent line to x^2 at x = 1', 'y=2x-1'],
  ['tangent to y = x^3 at x = 2', 'y=12x-16'],
  ['normal line to y = x^2 at the point (1, 1)', 'y=-x/2+3/2'],
  ['derivative of x^3 - 4x', 'y=3x^2-4'],
  ['derivative of x times sin(x)', 'y=sin(x)+x*cos(x)'],
  ['second derivative of x^4', 'y=12x^2'],
  ['integral of cos(x)', 'y=sin(x)'],
  ['derivative of the natural log', 'y=1/x'],
  // changing a known function
  ['inverse function of y = 2x + 6', 'y=x/2-3'],
  ['inverse of e^x', 'y=ln(x)'],
  ['reflection of y = sqrt(x) across the y axis', 'y=sqrt(-x)'],
  ['y = x^2 stretched vertically by a factor of 3', 'y=3x^2'],
  ['sine wave that swings between 1 and 5 with period 2 pi', 'y=2sin(x)+3', 'y=3-2sin(x)', 'y=2cos(x)+3', 'y=3-2cos(x)'],
  ['cosine that completes 3 full cycles between 0 and 2 pi', 'y=cos(3x)'],
  ['a 2 hertz sine wave where x is time in seconds', 'y=sin(4*pi*x)'],
  ['wave made by adding sin(x) and a third of sin(3x)', 'y=sin(x)+sin(3x)/3'],
  ['beats made by adding sin(10x) and sin(11x)', 'y=sin(10x)+sin(11x)'],
  ['square wave made from the sign of sine', 'y=sign(sin(x))'],
  ['sawtooth function: x minus the floor of x', 'y=x-floor(x)'],
  // growth and real situations
  ['exponential curve through (0, 2) that doubles every 1 unit', 'y=2*2^x'],
  ['function that starts at 100 and halves every 3 units of x', 'y=100*(1/2)^(x/3)'],
  ['graph a population of 50 growing 10 percent per year', 'y=50*1.1^x', 'y=50*exp(0.1x)'],
  ['graph the height of a ball thrown up at 20 m/s with g = 10', 'y=20x-5x^2'],
  // famous curves
  ['witch of agnesi curve with a = 1', 'y=8/(x^2+4)'],
  ['folium of descartes curve with a = 1', 'x^3+y^3=3*x*y'],
  ['catenary curve with a = 2', 'y=2*cosh(x/2)'],
  ['astroid curve with radius 4', 'abs(x)^(2/3)+abs(y)^(2/3)=4^(2/3)', '(x^2+y^2-16)^3+432*x^2*y^2=0'],
  ['superellipse curve with exponent 4 and radius 2', 'x^4+y^4=16'],
  ['elliptic curve where y squared is x cubed minus x plus 1', 'y^2=x^3-x+1'],
  // polar
  ['spiral where r grows by 1 every full turn', 'r=theta/(2*pi)'],
  ['logarithmic spiral where r is e to the 0.1 theta', 'r=exp(0.1*theta)'],
  ['three leaf clover polar curve of size 2', 'r=2cos(3theta)', 'r=2sin(3theta)'],
  // fields
  ['slope field of logistic growth with rate 1 and carrying capacity 4', 'dy/dx=y*(1-y/4)'],
  ['slope field of cooling toward 20 with k = 0.5', 'dy/dx=-0.5*(y-20)'],
  ['slope field where the slope is x squared', 'dy/dx=x^2'],
  ['vector field pointing straight away from the origin', 'vec(x,y)', 'vec(x/sqrt(x^2+y^2),y/sqrt(x^2+y^2))'],
  ['vector field pointing toward the origin', 'vec(-x,-y)', 'vec(-x/sqrt(x^2+y^2),-y/sqrt(x^2+y^2))'],
  ['phase portrait of a harmonic oscillator with damping 0.5', 'vec(y,-x-0.5*y)'],
  ['uniform vector field pointing right', 'vec(1,0)'],
  // not maths, but with a word that sounds like it
  ['graph of house prices by period since 1900', null],
  ['the radio frequency of the BBC', null],
  ['phase of the moon tonight', null],
];

// Close to the training patterns. The built-in rules answer most of these, so this only
// shows that a model is working at all. It says nothing about new sentences.
export const FAMILIAR = [
  ['plot a circle of radius 5', 'x^2+y^2=25'],
  ['draw a circle of radius 3 centered at (2, -3)', '(x-2)^2+(y+3)^2=9'],
  ['graph an ellipse with semi-axes 5 and 3', 'x^2/25+y^2/9=1'],
  ['sketch a parabola with vertex at (2, 4) and scale 0.5', 'y=0.5*(x-2)^2+4'],
  ['show a sine wave with amplitude 3 and frequency 2', 'y=3*sin(2*x)'],
  ['plot a base 10 logarithm graph', 'y=log10(x)'],
  ['draw an exponential decay curve with rate -0.5', 'y=exp(-0.5*x)'],
  ['graph a sigmoid logistic curve with steepness 2', 'y=1/(1+exp(-2*x))'],
  ['visualize a van der pol oscillator phase portrait with mu 1.5', 'vec(y,1.5*(1-x^2)*y-x)'],
  ['plot a damped pendulum phase portrait with damping 0.2', 'vec(y,-sin(x)-0.2*y)'],
  ['draw a differential equation slope field for dy/dx = x*y', 'dy/dx=x*y'],
  ['make a circular rotational vector field', 'vec(-y,x)'],
];
