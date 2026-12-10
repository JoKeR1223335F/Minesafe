import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkersTable } from './workers-table';

describe('WorkersTable', () => {
  let component: WorkersTable;
  let fixture: ComponentFixture<WorkersTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkersTable],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkersTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
